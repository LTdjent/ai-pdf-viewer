"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ChatMessage, ChatStreamEvent, Session } from "@/types";
import MessageBubble from "./MessageBubble";
import SelectionToolbar from "./SelectionToolbar";
import SessionSwitcher from "./SessionSwitcher";

interface ChatPanelProps {
  docId: string;
  sessions: Session[];
  currentSession: Session | null;
  initialMessages: ChatMessage[];
  /** 当前 PDF 中选中的文本（来自 PdfViewer） */
  selection: string;
  onClearSelection: () => void;
  /** 折叠面板（桌面端聚焦阅读时调用） */
  onCollapse?: () => void;
}

export default function ChatPanel({
  docId,
  sessions,
  currentSession,
  initialMessages,
  selection,
  onClearSelection,
  onCollapse,
}: ChatPanelProps) {
  const sessionId = currentSession?.id ?? null;
  // 由本组件持有消息状态；切换会话时上层通过 key 重新挂载以重置
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  // 用户主动关闭选区提示时记录被关闭的文本，避免同一段选区重复弹出
  const [dismissedSel, setDismissedSel] = useState<string>("");
  const scrollRef = useRef<HTMLDivElement>(null);

  // 自动滚到底
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  // 是否展示选区提示：有选区且未被用户关闭
  const showSelectionToolbar = !!selection && selection !== dismissedSel;

  const send = useCallback(
    async (question: string, sel: string | null) => {
      if (!sessionId || !question.trim() || sending) return;
      setSending(true);

      // 乐观插入用户消息
      const userMsg: ChatMessage = {
        id: `pending-user-${Date.now()}`,
        sessionId,
        role: "user",
        content: question,
        selection: sel,
        createdAt: new Date().toISOString(),
      };
      const assistantId = `pending-assistant-${Date.now()}`;
      const assistantPlaceholder: ChatMessage = {
        id: assistantId,
        sessionId,
        role: "assistant",
        content: "",
        selection: null,
        createdAt: new Date().toISOString(),
      };
      setMessages((m) => [...m, userMsg, assistantPlaceholder]);

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId, question, selection: sel }),
        });

        if (!res.ok || !res.body) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || `请求失败 (${res.status})`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let acc = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          // SSE 以两个换行分隔事件
          const frames = buffer.split("\n\n");
          buffer = frames.pop() ?? "";
          for (const frame of frames) {
            const line = frame.trim();
            if (!line.startsWith("data:")) continue;
            const json = line.slice(5).trim();
            if (!json) continue;
            const event = JSON.parse(json) as ChatStreamEvent;
            if (event.type === "delta") {
              acc += event.content;
              setMessages((m) =>
                m.map((msg) =>
                  msg.id === assistantId ? { ...msg, content: acc } : msg,
                ),
              );
            } else if (event.type === "done") {
              // 用服务端真实 id 替换临时 id
              setMessages((m) =>
                m.map((msg) =>
                  msg.id === assistantId
                    ? { ...msg, id: event.messageId, content: acc }
                    : msg,
                ),
              );
            } else if (event.type === "error") {
              setMessages((m) =>
                m.map((msg) =>
                  msg.id === assistantId
                    ? { ...msg, content: acc || `出错：${event.message}` }
                    : msg,
                ),
              );
            }
          }
        }
      } catch (e) {
        const msg = (e as Error).message || "发送失败";
        setMessages((m) =>
          m.map((ms) =>
            ms.id === assistantId ? { ...ms, content: `出错：${msg}` } : ms,
          ),
        );
      } finally {
        setSending(false);
      }
    },
    [sessionId, sending],
  );

  function handleSubmit() {
    const q = input.trim();
    if (!q) return;
    // 有可见选区时附带选区一起提问；否则整篇提问
    const sel = showSelectionToolbar ? selection : null;
    void send(q, sel);
    setInput("");
    if (sel) {
      setDismissedSel(selection);
      onClearSelection();
    }
  }

  return (
    <div className="flex h-full flex-col bg-neutral-50">
      <div className="flex shrink-0 items-center justify-between border-b border-neutral-200 bg-white px-3 py-2">
        <SessionSwitcher
          docId={docId}
          sessions={sessions}
          currentSession={currentSession}
        />
        {onCollapse && (
          <button
            type="button"
            onClick={onCollapse}
            className="hidden text-xs text-neutral-500 hover:text-neutral-800 lg:inline"
            title="收起，专注阅读"
          >
            收起 ›
          </button>
        )}
      </div>
      <div ref={scrollRef} className="flex-1 space-y-3 overflow-auto p-4">
        {messages.length === 0 && (
          <div className="mt-3 text-center text-sm text-neutral-400">
            {currentSession
              ? "向 AI 提问吧。可以直接对整篇文献提问，也可在左侧 PDF 中选中文字后提问。"
              : "点击上方「＋ 新建会话」开始对话。"}
          </div>
        )}
        {messages.map((m) => (
          <MessageBubble key={m.id} message={m} />
        ))}
      </div>

      <div className="shrink-0 border-t border-neutral-200 bg-white p-3">
        {showSelectionToolbar && (
          <SelectionToolbar
            selection={selection}
            onAsk={() => {
              // 聚焦输入框即可，选区提示保持显示
              const el = document.getElementById("chat-input");
              el?.focus();
            }}
            onClear={() => {
              setDismissedSel(selection);
              onClearSelection();
            }}
          />
        )}
        <div className="flex items-end gap-2">
          <textarea
            id="chat-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            rows={1}
            placeholder={
              showSelectionToolbar
                ? "针对选中内容提问…"
                : "对整篇文献提问…（Enter 发送，Shift+Enter 换行）"
            }
            className="max-h-32 min-h-[40px] flex-1 resize-none rounded-lg border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
          />
          <button
            type="button"
            onClick={handleSubmit}
            disabled={sending || !input.trim() || !sessionId}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-40"
          >
            {sending ? "回答中…" : "发送"}
          </button>
        </div>
      </div>
    </div>
  );
}
