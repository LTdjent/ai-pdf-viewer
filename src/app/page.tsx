"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import UploadButton from "@/components/UploadButton";
import type { DocumentMeta } from "@/types";

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export default function HomePage() {
  const [docs, setDocs] = useState<DocumentMeta[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/documents");
      const data = await res.json();
      setDocs(data.documents ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // 挂载时拉取文献列表；初始数据获取是 effect 的合理用法
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  async function handleDelete(id: string) {
    if (!confirm("确定删除这篇文献？相关的对话记录也会一并删除。")) return;
    const res = await fetch(`/api/documents/${id}`, { method: "DELETE" });
    if (res.ok) setDocs((d) => d.filter((x) => x.id !== id));
  }

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 p-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">AI 文献阅读</h1>
          <p className="mt-1 text-sm text-neutral-500">
            上传文字版 PDF，选中内容或对整篇向 AI 提问。
          </p>
        </div>
        <UploadButton onUploaded={() => { void refresh(); }} />
      </header>

      <section>
        <h2 className="mb-3 text-sm font-medium text-neutral-500">文献库</h2>
        {loading ? (
          <p className="text-sm text-neutral-400">加载中…</p>
        ) : docs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-neutral-300 p-10 text-center text-sm text-neutral-400">
            还没有文献。点击右上角“上传 PDF”开始。
          </div>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {docs.map((doc) => (
              <li
                key={doc.id}
                className="group flex flex-col rounded-xl border border-neutral-200 bg-white p-4 hover:shadow-sm"
              >
                <Link href={`/read/${doc.id}`} className="flex-1 text-inherit">
                  <h3 className="line-clamp-2 font-medium text-neutral-900">
                    {doc.originalName}
                  </h3>
                  <p className="mt-2 text-xs text-neutral-500">
                    {doc.pages} 页 · {formatBytes(doc.sizeBytes)}
                  </p>
                  <p className="mt-1 text-xs text-neutral-400">
                    上传于 {new Date(doc.uploadedAt).toLocaleString()}
                  </p>
                </Link>
                <div className="mt-3 flex justify-end">
                  <button
                    type="button"
                    onClick={() => handleDelete(doc.id)}
                    className="text-xs text-neutral-400 hover:text-red-600"
                  >
                    删除
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
