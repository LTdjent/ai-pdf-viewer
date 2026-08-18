import type { ChatMessage } from "@/types";

const SYSTEM_PROMPT =
  process.env.LLM_SYSTEM_PROMPT?.trim() ||
  "你是一个专业的文献阅读助手。用户会提供一篇文献的全文，并可能选中其中一段文字来提问。" +
    "请基于所提供的文献内容作答，使用中文，语言简洁、专业、准确。" +
    "如果问题超出文献范围或无法从给定内容回答，请明确说明。引用文献内容时尽量贴合原文。";

/** 上下文窗口保护：截断过长的全文 */
const MAX_FULL_TEXT_CHARS = 120_000;

function clampFullText(text: string): string {
  if (text.length <= MAX_FULL_TEXT_CHARS) return text;
  return text.slice(0, MAX_FULL_TEXT_CHARS) + "\n\n[…全文过长，已截断…]";
}

/**
 * 构造发给 LLM 的消息数组。
 *
 * 消息顺序：system(含全文) → 历史问答 → 本次 user(选区 + 问题)。
 *
 * 将全文并入 system 消息、历史问答置于全文之后，使同一篇文献的多轮对话共享
 * 稳定的 "system + 全文" 前缀，从而命中 OpenAI 兼容服务的 prompt caching，
 * 避免每轮因历史增长导致全文被重新计费/重算。
 *
 * - 整篇模式：selection 为空，user 消息仅含问题
 * - 选区模式：selection 为用户选中的片段，user 消息含选区与问题
 * history 为该文档最近的对话（已按时间正序），不含本次问题。
 */
export function buildChatMessages(params: {
  fullText: string;
  question: string;
  selection?: string | null;
  history?: ChatMessage[];
}): { role: "system" | "user" | "assistant"; content: string }[] {
  const { fullText, question, selection, history = [] } = params;
  const text = clampFullText(fullText);

  // 全文并入 system 消息，构成多轮对话间稳定的可缓存前缀
  const systemContent = `${SYSTEM_PROMPT}\n\n【文献全文】\n${text}`;

  // 本次 user 消息只携带本轮变化的部分：选区（若有）与问题
  const userContent = selection
    ? [
        "【用户选中的片段】",
        selection,
        "",
        "【用户的问题】",
        question,
        "",
        "请主要基于选中的片段回答；必要时结合文献全文补充说明。",
      ].join("\n")
    : [
        "【用户的问题】",
        question,
        "",
        "请基于文献全文回答用户的问题。",
      ].join("\n");

  const messages: { role: "system" | "user" | "assistant"; content: string }[] =
    [{ role: "system", content: systemContent }];

  for (const m of history) {
    messages.push({ role: m.role, content: m.content });
  }
  messages.push({ role: "user", content: userContent });
  return messages;
}
