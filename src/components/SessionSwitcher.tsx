"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Session } from "@/types";

interface SessionSwitcherProps {
  docId: string;
  sessions: Session[];
  currentSession: Session | null;
}

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60_000);
  if (min < 1) return "刚刚";
  if (min < 60) return `${min} 分钟前`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} 小时前`;
  const day = Math.floor(hr / 24);
  if (day < 30) return `${day} 天前`;
  return new Date(iso).toLocaleDateString();
}

export default function SessionSwitcher({
  docId,
  sessions,
  currentSession,
}: SessionSwitcherProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // 点击外部关闭下拉
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  function switchTo(id: string) {
    setOpen(false);
    router.replace(`/read/${docId}?s=${id}`);
  }

  async function createSession() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/documents/${docId}/sessions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const data = await res.json();
      if (res.ok && data.session?.id) {
        setOpen(false);
        router.replace(`/read/${docId}?s=${data.session.id}`);
      }
    } finally {
      setBusy(false);
    }
  }

  async function deleteSession(id: string, title: string) {
    if (!confirm(`确定删除会话「${title}」？该会话的全部对话将一并删除。`)) return;
    const res = await fetch(
      `/api/documents/${docId}/sessions/${id}`,
      { method: "DELETE" },
    );
    if (!res.ok) return;
    // 删除的是当前会话 → 回退到无 ?s 的 URL，服务端自动选最近会话
    if (id === currentSession?.id) {
      router.replace(`/read/${docId}`);
    }
  }

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex max-w-full items-center gap-1 text-sm font-medium text-neutral-700 hover:text-neutral-900"
        title="切换 / 管理会话"
      >
        <span className="truncate">
          {currentSession ? currentSession.title : "（暂无会话）"}
        </span>
        <span className="text-xs text-neutral-400">▾</span>
      </button>

      {open && (
        <div className="absolute left-0 top-full z-20 mt-1 w-72 rounded-lg border border-neutral-200 bg-white p-2 shadow-lg">
          <div className="mb-1 flex items-center justify-between px-1">
            <span className="text-xs text-neutral-400">会话列表</span>
            <button
              type="button"
              onClick={createSession}
              disabled={busy}
              className="rounded bg-neutral-900 px-2 py-0.5 text-xs text-white hover:bg-neutral-700 disabled:opacity-50"
            >
              {busy ? "…" : "＋ 新建会话"}
            </button>
          </div>
          <ul className="max-h-72 space-y-0.5 overflow-auto">
            {sessions.length === 0 && (
              <li className="px-2 py-3 text-center text-xs text-neutral-400">
                还没有会话
              </li>
            )}
            {sessions.map((s) => {
              const active = s.id === currentSession?.id;
              return (
                <li key={s.id}>
                  <div
                    className={`group flex items-center gap-1 rounded px-2 py-1.5 ${
                      active ? "bg-blue-50" : "hover:bg-neutral-50"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => switchTo(s.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="truncate text-sm text-neutral-800">
                        {s.title}
                      </div>
                      <div className="text-xs text-neutral-400">
                        {relativeTime(s.updatedAt)}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteSession(s.id, s.title)}
                      className="shrink-0 rounded px-1 text-xs text-neutral-300 opacity-0 hover:text-red-600 group-hover:opacity-100"
                      title="删除会话"
                    >
                      ✕
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
