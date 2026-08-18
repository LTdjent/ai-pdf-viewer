"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/TextLayer.css";
import "react-pdf/dist/Page/AnnotationLayer.css";

// 用打包内的 pdfjs-dist worker，避免 CDN 依赖
pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

interface PdfViewerProps {
  url: string;
  /** 用户选中文字后触发（文本为空时也会触发，表示取消选区） */
  onSelectionChange?: (text: string) => void;
}

export default function PdfViewer({ url, onSelectionChange }: PdfViewerProps) {
  const [numPages, setNumPages] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState(0);
  const [scale, setScale] = useState(1.2);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const containerRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<Array<HTMLDivElement | null>>([]);
  // 各页可见比例，用于滚动时计算当前页
  const ratios = useRef<Map<number, number>>(new Map());

  const handleDocumentLoad = useCallback(({ numPages }: { numPages: number }) => {
    setNumPages(numPages);
    setLoading(false);
    setError(null);
  }, []);

  const handleDocumentError = useCallback((e: Error) => {
    setError(e.message || "加载 PDF 失败");
    setLoading(false);
  }, []);

  // 文字层在鼠标抬起后捕获选区文本
  useEffect(() => {
    const el = containerRef.current;
    if (!el || !onSelectionChange) return;
    const handleUp = () => {
      const sel = window.getSelection();
      const text = sel ? sel.toString().trim() : "";
      if (sel && sel.anchorNode && el.contains(sel.anchorNode)) {
        onSelectionChange(text);
      }
    };
    el.addEventListener("mouseup", handleUp);
    return () => el.removeEventListener("mouseup", handleUp);
  }, [onSelectionChange]);

  // 滚动时更新当前页码（取可见比例最高的一页）
  useEffect(() => {
    const root = containerRef.current;
    if (!root || numPages === 0) return;
    ratios.current.clear();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const page = Number((e.target as HTMLElement).dataset.pageNumber);
          ratios.current.set(page, e.intersectionRatio);
        }
        let bestPage = 0;
        let bestRatio = -1;
        ratios.current.forEach((r, p) => {
          if (r > bestRatio) {
            bestRatio = r;
            bestPage = p;
          }
        });
        if (bestRatio >= 0) setCurrentPage(bestPage);
      },
      { root, threshold: [0, 0.25, 0.5, 0.75, 1] },
    );
    pageRefs.current.forEach((el) => el && observer.observe(el));
    return () => observer.disconnect();
  }, [numPages]);

  return (
    <div className="flex h-full flex-col">
      {/* 工具栏 */}
      <div className="flex shrink-0 items-center gap-2 border-b border-neutral-200 bg-white px-3 py-2 text-sm">
        <span className="tabular-nums text-neutral-600">
          {currentPage || (loading ? "…" : 1)} / {numPages || "…"}
        </span>
        <div className="mx-2 h-4 w-px bg-neutral-200" />
        <button
          type="button"
          className="rounded px-2 py-1 text-neutral-600 hover:bg-neutral-100"
          onClick={() => setScale((s) => Math.max(0.6, +(s - 0.2).toFixed(2)))}
        >
          缩小
        </button>
        <span className="tabular-nums w-12 text-center text-neutral-600">
          {Math.round(scale * 100)}%
        </span>
        <button
          type="button"
          className="rounded px-2 py-1 text-neutral-600 hover:bg-neutral-100"
          onClick={() => setScale((s) => Math.min(3, +(s + 0.2).toFixed(2)))}
        >
          放大
        </button>
        <span className="ml-auto text-xs text-neutral-400">滚轮连续翻页</span>
      </div>

      {/* 文档区：所有页连续垂直排列，容器原生滚动 */}
      <div
        ref={containerRef}
        className="relative flex-1 overflow-auto bg-neutral-200/60"
      >
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center text-neutral-500">
            正在加载 PDF…
          </div>
        )}
        {error && (
          <div className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-red-600">
            加载失败：{error}
          </div>
        )}
        <div className="flex flex-col items-center gap-4 py-4">
          <Document
            file={url}
            onLoadSuccess={handleDocumentLoad}
            onLoadError={handleDocumentError}
            loading=""
            className="flex flex-col items-center gap-4"
          >
            {Array.from({ length: numPages }, (_, i) => i + 1).map((p) => (
              <div
                key={p}
                data-page-number={p}
                ref={(el) => {
                  pageRefs.current[p - 1] = el;
                }}
                className="shadow-md"
              >
                <Page pageNumber={p} scale={scale} />
              </div>
            ))}
          </Document>
        </div>
      </div>
    </div>
  );
}
