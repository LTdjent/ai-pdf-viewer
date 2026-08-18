import { notFound } from "next/navigation";
import Link from "next/link";
import { getDocument, listMessages, listSessions } from "@/lib/db";
import { isUuid } from "@/lib/util";
import ReadClient from "@/components/ReadClient";
import type { ChatMessage, Session } from "@/types";

export const dynamic = "force-dynamic";

export default async function ReadPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ s?: string }>;
}) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const doc = getDocument(id);
  if (!doc) notFound();

  const sessions = listSessions(id);

  // 选定当前会话：URL 中的 ?s= 合法且属于该文档则用之，否则取最近活跃的一个
  const { s } = await searchParams;
  let currentSession: Session | null = null;
  if (s && isUuid(s)) {
    currentSession = sessions.find((x) => x.id === s) ?? null;
  }
  if (!currentSession) {
    currentSession = sessions[0] ?? null;
  }

  const messages = currentSession
    ? (listMessages(currentSession.id) as ChatMessage[])
    : [];

  return (
    <div className="flex h-screen flex-col">
      <header className="flex shrink-0 items-center justify-between border-b border-neutral-200 bg-white px-4 py-2">
        <div className="min-w-0">
          <Link
            href="/"
            className="text-xs text-neutral-500 hover:text-neutral-800"
          >
            ← 返回文献库
          </Link>
          <h1 className="truncate text-sm font-medium text-neutral-900">
            {doc.originalName}
          </h1>
        </div>
        <span className="shrink-0 text-xs text-neutral-400">
          {doc.pages} 页
        </span>
      </header>
      <ReadClient
        docId={id}
        sessions={sessions}
        currentSession={currentSession}
        initialMessages={messages}
      />
    </div>
  );
}
