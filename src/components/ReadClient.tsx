"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import ChatPanel from "./ChatPanel";
import type { ChatMessage, Session } from "@/types";

// react-pdf 依赖浏览器 API（worker、canvas），需关闭 SSR
const PdfViewer = dynamic(() => import("./PdfViewer"), { ssr: false });

interface ReadClientProps {
  docId: string;
  sessions: Session[];
  currentSession: Session | null;
  initialMessages: ChatMessage[];
}

export default function ReadClient({
  docId,
  sessions,
  currentSession,
  initialMessages,
}: ReadClientProps) {
  const router = useRouter();
  const [selection, setSelection] = useState("");
  const [chatOpen, setChatOpen] = useState(true);

  // 文档打开时若尚无任何会话，自动新建一个并跳转，保持"打开即有对话"体验
  useEffect(() => {
    if (sessions.length === 0) {
      void (async () => {
        const res = await fetch(`/api/documents/${docId}/sessions`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        });
        const data = await res.json();
        if (res.ok && data.session?.id) {
          router.replace(`/read/${docId}?s=${data.session.id}`);
        }
      })();
    }
    // 仅在初始挂载时执行；session 数量后续变化不应重复触发
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex flex-1 overflow-hidden">
      {/* PDF 阅读区：桌面端始终显示，折叠时占满宽度 */}
      <div className="relative hidden min-h-0 min-w-0 flex-1 lg:block">
        <PdfViewer
          url={`/api/documents/${docId}/file`}
          onSelectionChange={setSelection}
        />
        {/* 折叠时，右边缘显示展开按钮 */}
        {!chatOpen && (
          <button
            type="button"
            onClick={() => setChatOpen(true)}
            className="absolute right-0 top-1/2 z-10 flex -translate-y-1/2 items-center gap-1 rounded-l-lg border border-r-0 border-neutral-200 bg-white px-2 py-4 text-sm font-medium text-neutral-700 shadow-sm hover:bg-neutral-50"
            title="展开 AI 对话"
          >
            <span style={{ writingMode: "vertical-rl" }}>AI 对话</span>
          </button>
        )}
      </div>

      {/* 聊天区：折叠时隐藏但保持挂载，保留流式状态与消息。
          key 绑定 sessionId：切换会话时 ChatPanel 重新挂载，自动重置消息/输入状态 */}
      <div
        className={`flex min-h-0 min-w-0 flex-col ${
          chatOpen ? "w-full lg:w-[42%] lg:border-l lg:border-neutral-200" : "hidden"
        }`}
      >
        <ChatPanel
          key={currentSession?.id ?? "none"}
          docId={docId}
          sessions={sessions}
          currentSession={currentSession}
          initialMessages={initialMessages}
          selection={selection}
          onClearSelection={() => setSelection("")}
          onCollapse={() => setChatOpen(false)}
        />
      </div>

      {/* 移动端且聊天已折叠时，给一个重新打开的入口 */}
      {!chatOpen && (
        <div className="flex flex-1 items-center justify-center bg-neutral-100 p-6 text-center text-sm text-neutral-500 lg:hidden">
          <button
            type="button"
            onClick={() => setChatOpen(true)}
            className="rounded-lg bg-neutral-900 px-4 py-2 text-white hover:bg-neutral-700"
          >
            打开 AI 对话
          </button>
        </div>
      )}
    </div>
  );
}
