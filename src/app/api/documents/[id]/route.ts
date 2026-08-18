import { NextResponse } from "next/server";
import { getDocument, deleteDocument } from "@/lib/db";
import { isUuid } from "@/lib/util";
import { unlinkSync } from "node:fs";
import { join } from "node:path";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: "无效的 id" }, { status: 400 });
  const doc = getDocument(id);
  if (!doc) return NextResponse.json({ error: "文献不存在" }, { status: 404 });
  return NextResponse.json({
    document: {
      id: doc.id,
      originalName: doc.originalName,
      pages: doc.pages,
      sizeBytes: doc.sizeBytes,
      uploadedAt: doc.uploadedAt,
    },
  });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: "无效的 id" }, { status: 400 });
  const doc = getDocument(id);
  if (!doc) return NextResponse.json({ error: "文献不存在" }, { status: 404 });
  const ok = deleteDocument(id);
  if (!ok) return NextResponse.json({ error: "删除失败" }, { status: 500 });
  if (doc.filename) {
    try {
      unlinkSync(join(process.cwd(), "data", "pdfs", doc.filename));
    } catch {
      // 数据库已删，文件缺失不阻塞
    }
  }
  return NextResponse.json({ ok: true });
}
