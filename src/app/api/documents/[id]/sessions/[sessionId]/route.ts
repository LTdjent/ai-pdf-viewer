import { NextResponse } from "next/server";
import { deleteSession, getDocument, getSession } from "@/lib/db";
import { isUuid } from "@/lib/util";

export const runtime = "nodejs";

// 删除会话（需确认会话属于该文档）
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string; sessionId: string }> },
) {
  const { id, sessionId } = await params;
  if (!isUuid(id) || !isUuid(sessionId)) {
    return NextResponse.json({ error: "无效的 id" }, { status: 400 });
  }
  if (!getDocument(id)) {
    return NextResponse.json({ error: "文献不存在" }, { status: 404 });
  }
  const session = getSession(sessionId);
  if (!session || session.docId !== id) {
    return NextResponse.json({ error: "会话不存在" }, { status: 404 });
  }
  const ok = deleteSession(sessionId);
  if (!ok) return NextResponse.json({ error: "删除失败" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
