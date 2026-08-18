import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { getDocument } from "@/lib/db";
import { isUuid } from "@/lib/util";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: "无效的 id" }, { status: 400 });
  const doc = getDocument(id);
  if (!doc) return NextResponse.json({ error: "文献不存在" }, { status: 404 });
  if (!doc.filename) return NextResponse.json({ error: "PDF 文件缺失" }, { status: 410 });

  const filePath = join(process.cwd(), "data", "pdfs", doc.filename);
  let buf: Buffer;
  try {
    buf = await readFile(filePath);
  } catch {
    return NextResponse.json({ error: "PDF 文件缺失" }, { status: 410 });
  }

  return new NextResponse(buf as unknown as BodyInit, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Length": String(buf.length),
      "Cache-Control": "private, max-age=3600",
    },
  });
}
