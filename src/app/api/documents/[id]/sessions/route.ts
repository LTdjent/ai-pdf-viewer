import { NextResponse } from "next/server";
import { createSession, getDocument, listSessions } from "@/lib/db";
import { isUuid, newId, nowIso } from "@/lib/util";
import type { Session } from "@/types";

export const runtime = "nodejs";

// 列出文档下的全部会话（最近活跃在前）
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: "无效的 id" }, { status: 400 });
  if (!getDocument(id)) {
    return NextResponse.json({ error: "文献不存在" }, { status: 404 });
  }
  const sessions = listSessions(id);
  return NextResponse.json({ sessions });
}

// 新建会话
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: "无效的 id" }, { status: 400 });
  if (!getDocument(id)) {
    return NextResponse.json({ error: "文献不存在" }, { status: 404 });
  }

  const body = await request.json().catch(() => ({}));
  const title =
    typeof body?.title === "string" && body.title.trim()
      ? body.title.trim().slice(0, 60)
      : "新建会话";

  const ts = nowIso();
  const session: Session = {
    id: newId(),
    docId: id,
    title,
    createdAt: ts,
    updatedAt: ts,
  };
  createSession(session);
  return NextResponse.json({ session }, { status: 201 });
}
