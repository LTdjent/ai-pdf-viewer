import { NextResponse } from "next/server";
import {
  getDocument,
  getDocumentFullText,
  getRecentMessages,
  getSession,
  insertMessage,
  listMessages,
  touchSession,
  updateSessionTitle,
} from "@/lib/db";
import { buildChatMessages } from "@/lib/prompts";
import { getLlmConfig, streamChat } from "@/lib/llm";
import { isUuid, newId, nowIso, sseData } from "@/lib/util";
import type { ChatRequest, ChatStreamEvent } from "@/types";

export const runtime = "nodejs";
export const maxDuration = 120;

function encode(event: ChatStreamEvent): string {
  return sseData(event);
}

export async function POST(request: Request) {
  let body: ChatRequest;
  try {
    body = (await request.json()) as ChatRequest;
  } catch {
    return NextResponse.json({ error: "请求体不是合法 JSON" }, { status: 400 });
  }

  const { sessionId, question, selection } = body;
  if (!sessionId || !isUuid(sessionId)) {
    return NextResponse.json({ error: "sessionId 缺失或格式不正确" }, { status: 400 });
  }
  if (!question || !question.trim()) {
    return NextResponse.json({ error: "question 不能为空" }, { status: 400 });
  }
  const sel = selection?.trim() ? selection.trim() : null;

  const session = getSession(sessionId);
  if (!session) {
    return NextResponse.json({ error: "会话不存在" }, { status: 404 });
  }
  if (!getDocument(session.docId)) {
    return NextResponse.json({ error: "文献不存在" }, { status: 404 });
  }
  const fullText = getDocumentFullText(session.docId);
  if (!fullText) {
    return NextResponse.json({ error: "文献全文缺失" }, { status: 500 });
  }

  const cfg = getLlmConfig();
  if ("error" in cfg) {
    return NextResponse.json({ error: cfg.error }, { status: 500 });
  }

  const history = getRecentMessages(sessionId, 8);
  const messages = buildChatMessages({ fullText, question, selection: sel, history });

  // 持久化用户消息
  const userMsgId = newId();
  const ts = nowIso();
  insertMessage({
    id: userMsgId,
    sessionId,
    role: "user",
    content: question,
    selection: sel,
    createdAt: ts,
  });

  // 首条消息时用问题前缀作为会话标题，替代默认的"新建会话"
  if (session.title === "新建会话" && listMessages(sessionId).length === 1) {
    const autoTitle = question.trim().slice(0, 20) || "新建会话";
    updateSessionTitle(sessionId, autoTitle);
  }

  const assistantMsgId = newId();
  const encoder = new TextEncoder();
  let accumulated = "";

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (e: ChatStreamEvent) => controller.enqueue(encoder.encode(encode(e)));
      try {
        for await (const delta of streamChat(cfg.config, messages)) {
          accumulated += delta;
          send({ type: "delta", content: delta });
        }
        // 持久化 assistant 消息（即便为空也存，便于对话连续性）
        insertMessage({
          id: assistantMsgId,
          sessionId,
          role: "assistant",
          content: accumulated,
          selection: null,
          createdAt: nowIso(),
        });
        send({ type: "done", messageId: assistantMsgId });
      } catch (e) {
        const msg = (e as Error).message || "LLM 调用失败";
        // 已有部分内容时也持久化，避免历史丢失
        if (accumulated) {
          insertMessage({
            id: assistantMsgId,
            sessionId,
            role: "assistant",
            content: accumulated,
            selection: null,
            createdAt: nowIso(),
          });
        }
        send({ type: "error", message: msg });
      } finally {
        touchSession(sessionId, nowIso());
        controller.close();
      }
    },
  });

  return new NextResponse(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
