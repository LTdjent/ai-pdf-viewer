import { NextResponse } from "next/server";
import { listDocuments } from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
  const docs = listDocuments();
  // 不向前端暴露磁盘文件名
  const safe = docs.map((d) => ({
    id: d.id,
    originalName: d.originalName,
    pages: d.pages,
    sizeBytes: d.sizeBytes,
    uploadedAt: d.uploadedAt,
  }));
  return NextResponse.json({ documents: safe });
}
