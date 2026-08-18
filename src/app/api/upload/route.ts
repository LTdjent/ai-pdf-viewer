import { NextResponse } from "next/server";
import { mkdirSync, writeFileSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { newId, nowIso } from "@/lib/util";
import { insertDocument } from "@/lib/db";
import { extractPdfText } from "@/lib/pdf";
import type { DocumentMeta } from "@/types";

export const runtime = "nodejs";
// 上传+提取可能较慢，避免 Edge 超时
export const maxDuration = 60;

const PDFS_DIR = join(process.cwd(), "data", "pdfs");
const MAX_BYTES = 50 * 1024 * 1024; // 50MB

function safeUnlink(p: string) {
  try {
    unlinkSync(p);
  } catch {
    // 忽略：文件可能不存在
  }
}

export async function POST(request: Request) {
  const formData = await request.formData().catch(() => null);
  if (!formData) {
    return NextResponse.json({ error: "请使用 multipart/form-data 上传" }, { status: 400 });
  }
  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "缺少 file 字段" }, { status: 400 });
  }
  if (!file.name.toLowerCase().endsWith(".pdf")) {
    return NextResponse.json({ error: "仅支持 .pdf 文件" }, { status: 400 });
  }
  if (file.size === 0) {
    return NextResponse.json({ error: "文件为空" }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "文件过大（上限 50MB）" }, { status: 413 });
  }

  // 用 Buffer 持有一份独立拷贝用于落盘，避免 pdfjs 解析时
  // transfer 掉底层 ArrayBuffer 导致后续写入 0 字节
  const fileBuf = Buffer.from(await file.arrayBuffer());
  const bytes = new Uint8Array(fileBuf.buffer, fileBuf.byteOffset, fileBuf.byteLength);
  const id = newId();
  const filename = `${id}.pdf`;

  // 先落盘，再提取；提取失败时删除已落盘文件
  mkdirSync(PDFS_DIR, { recursive: true });
  writeFileSync(join(PDFS_DIR, filename), fileBuf);

  let pages = 0;
  let fullText = "";
  try {
    const extracted = await extractPdfText(bytes);
    pages = extracted.totalPages;
    fullText = extracted.text.trim();
  } catch (e) {
    safeUnlink(join(PDFS_DIR, filename));
    return NextResponse.json(
      { error: `PDF 解析失败：${(e as Error).message}` },
      { status: 422 },
    );
  }
  if (!fullText) {
    safeUnlink(join(PDFS_DIR, filename));
    return NextResponse.json(
      { error: "未能从 PDF 中提取到任何文字。该文件可能是扫描版，暂不支持。" },
      { status: 422 },
    );
  }

  const uploadedAt = nowIso();
  insertDocument({
    id,
    originalName: file.name,
    filename,
    pages,
    sizeBytes: file.size,
    fullText,
    uploadedAt,
  });

  const meta: DocumentMeta = {
    id,
    originalName: file.name,
    pages,
    sizeBytes: file.size,
    uploadedAt,
  };
  return NextResponse.json({ document: meta }, { status: 201 });
}
