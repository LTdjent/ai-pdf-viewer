import Database from "better-sqlite3";
import type { Database as DB } from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { dirname, join } from "node:path";
import type { ChatMessage, DocumentMeta, Session } from "@/types";

const DB_PATH = join(process.cwd(), "data", "index.db");

let _db: DB | null = null;

function getDb(): DB {
  if (_db) return _db;
  mkdirSync(dirname(DB_PATH), { recursive: true });
  const db = new Database(DB_PATH);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  migrate(db);
  _db = db;
  return db;
}

function migrate(db: DB) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS documents (
      id            TEXT PRIMARY KEY,
      original_name TEXT NOT NULL,
      filename      TEXT NOT NULL,
      pages         INTEGER NOT NULL DEFAULT 0,
      size_bytes    INTEGER NOT NULL DEFAULT 0,
      full_text     TEXT NOT NULL DEFAULT '',
      uploaded_at   TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id         TEXT PRIMARY KEY,
      doc_id     TEXT NOT NULL,
      title      TEXT NOT NULL DEFAULT '新建会话',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (doc_id) REFERENCES documents(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_doc_id ON sessions(doc_id, updated_at DESC);
  `);

  // messages 表：新 schema 挂在 session_id；旧 schema 挂在 doc_id，需要迁移
  const cols = db.prepare("PRAGMA table_info(messages)").all() as {
    name: string;
  }[];
  const hasMessagesTable = cols.length > 0;
  const hasSessionId = cols.some((c) => c.name === "session_id");
  const hasDocId = cols.some((c) => c.name === "doc_id");

  if (!hasMessagesTable) {
    // 全新部署：直接建新 schema
    db.exec(`
      CREATE TABLE messages (
        id         TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        role       TEXT NOT NULL CHECK (role IN ('user','assistant')),
        content    TEXT NOT NULL,
        selection  TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_messages_session_id ON messages(session_id, created_at);
    `);
  } else if (hasDocId && !hasSessionId) {
    // 旧 schema：为每个已有对话的文档回填一个会话，并把消息改挂到该会话
    migrateMessagesToSessions(db);
  } else {
    // 已是新 schema：仅确保索引存在
    db.exec(
      "CREATE INDEX IF NOT EXISTS idx_messages_session_id ON messages(session_id, created_at)",
    );
  }
}

/** 把旧 messages(doc_id) 迁移到新 messages(session_id) schema，保留现有对话 */
function migrateMessagesToSessions(db: DB) {
  db.exec("BEGIN");
  try {
    // 为每个有消息的文档建一个会话，时间取该文档消息的最早/最晚时间
    db.exec(`
      CREATE TABLE migration_session_map (
        doc_id     TEXT NOT NULL,
        session_id TEXT NOT NULL,
        PRIMARY KEY (doc_id)
      );
    `);
    const docs = db
      .prepare(
        `SELECT doc_id, MIN(created_at) AS created_at, MAX(created_at) AS updated_at
         FROM messages GROUP BY doc_id`,
      )
      .all() as { doc_id: string; created_at: string; updated_at: string }[];
    const insertSession = db.prepare(
      `INSERT INTO sessions (id, doc_id, title, created_at, updated_at)
       VALUES (?, ?, '已有对话', ?, ?)`,
    );
    const insertMap = db.prepare(
      "INSERT INTO migration_session_map (doc_id, session_id) VALUES (?, ?)",
    );
    for (const d of docs) {
      const sid = randomUUID();
      insertSession.run(sid, d.doc_id, d.created_at, d.updated_at);
      insertMap.run(d.doc_id, sid);
    }

    // 建新 schema 表并搬数据
    db.exec(`
      CREATE TABLE messages_new (
        id         TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        role       TEXT NOT NULL CHECK (role IN ('user','assistant')),
        content    TEXT NOT NULL,
        selection  TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
      );
    `);
    db.exec(`
      INSERT INTO messages_new (id, session_id, role, content, selection, created_at)
      SELECT m.id, map.session_id, m.role, m.content, m.selection, m.created_at
      FROM messages m
      JOIN migration_session_map map ON m.doc_id = map.doc_id;
    `);
    db.exec(`
      DROP TABLE messages;
      ALTER TABLE messages_new RENAME TO messages;
      CREATE INDEX IF NOT EXISTS idx_messages_session_id ON messages(session_id, created_at);
      DROP TABLE migration_session_map;
    `);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

// ---------- 行映射 ----------

interface DocumentRow {
  id: string;
  original_name: string;
  filename: string;
  pages: number;
  size_bytes: number;
  full_text: string;
  uploaded_at: string;
}

interface SessionRow {
  id: string;
  doc_id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

interface MessageRow {
  id: string;
  session_id: string;
  role: "user" | "assistant";
  content: string;
  selection: string | null;
  created_at: string;
}

function rowToMeta(row: DocumentRow): DocumentMeta {
  return {
    id: row.id,
    originalName: row.original_name,
    filename: row.filename,
    pages: row.pages,
    sizeBytes: row.size_bytes,
    uploadedAt: row.uploaded_at,
  };
}

function rowToSession(row: SessionRow): Session {
  return {
    id: row.id,
    docId: row.doc_id,
    title: row.title,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rowToMessage(row: MessageRow): ChatMessage {
  return {
    id: row.id,
    sessionId: row.session_id,
    role: row.role,
    content: row.content,
    selection: row.selection,
    createdAt: row.created_at,
  };
}

// ---------- 文档 CRUD ----------

export function insertDocument(input: {
  id: string;
  originalName: string;
  filename: string;
  pages: number;
  sizeBytes: number;
  fullText: string;
  uploadedAt: string;
}): void {
  getDb()
    .prepare(
      `INSERT INTO documents (id, original_name, filename, pages, size_bytes, full_text, uploaded_at)
       VALUES (@id, @originalName, @filename, @pages, @sizeBytes, @fullText, @uploadedAt)`,
    )
    .run(input);
}

export function listDocuments(): DocumentMeta[] {
  const rows = getDb()
    .prepare("SELECT * FROM documents ORDER BY uploaded_at DESC")
    .all() as DocumentRow[];
  return rows.map(rowToMeta);
}

export function getDocument(id: string): DocumentMeta | null {
  const row = getDb()
    .prepare("SELECT * FROM documents WHERE id = ?")
    .get(id) as DocumentRow | undefined;
  return row ? rowToMeta(row) : null;
}

export function getDocumentFullText(id: string): string | null {
  const row = getDb()
    .prepare("SELECT full_text FROM documents WHERE id = ?")
    .get(id) as { full_text: string } | undefined;
  return row ? row.full_text : null;
}

export function deleteDocument(id: string): boolean {
  const res = getDb().prepare("DELETE FROM documents WHERE id = ?").run(id);
  return res.changes > 0;
}

// ---------- 会话 CRUD ----------

export function createSession(input: {
  id: string;
  docId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}): void {
  getDb()
    .prepare(
      `INSERT INTO sessions (id, doc_id, title, created_at, updated_at)
       VALUES (@id, @docId, @title, @createdAt, @updatedAt)`,
    )
    .run(input);
}

/** 列出文档下的全部会话，最近活跃在前 */
export function listSessions(docId: string): Session[] {
  const rows = getDb()
    .prepare("SELECT * FROM sessions WHERE doc_id = ? ORDER BY updated_at DESC, id DESC")
    .all(docId) as SessionRow[];
  return rows.map(rowToSession);
}

export function getSession(id: string): Session | null {
  const row = getDb()
    .prepare("SELECT * FROM sessions WHERE id = ?")
    .get(id) as SessionRow | undefined;
  return row ? rowToSession(row) : null;
}

export function deleteSession(id: string): boolean {
  const res = getDb().prepare("DELETE FROM sessions WHERE id = ?").run(id);
  return res.changes > 0;
}

/** 更新会话的 updated_at 为当前时刻 */
export function touchSession(id: string, updatedAt: string): void {
  getDb()
    .prepare("UPDATE sessions SET updated_at = ? WHERE id = ?")
    .run(updatedAt, id);
}

export function updateSessionTitle(id: string, title: string): void {
  getDb()
    .prepare("UPDATE sessions SET title = ? WHERE id = ?")
    .run(title, id);
}

// ---------- 消息 CRUD ----------

export function insertMessage(input: {
  id: string;
  sessionId: string;
  role: "user" | "assistant";
  content: string;
  selection: string | null;
  createdAt: string;
}): void {
  getDb()
    .prepare(
      `INSERT INTO messages (id, session_id, role, content, selection, created_at)
       VALUES (@id, @sessionId, @role, @content, @selection, @createdAt)`,
    )
    .run(input);
}

export function listMessages(sessionId: string): ChatMessage[] {
  const rows = getDb()
    .prepare(
      "SELECT * FROM messages WHERE session_id = ? ORDER BY created_at ASC, id ASC",
    )
    .all(sessionId) as MessageRow[];
  return rows.map(rowToMessage);
}

/** 取最近 N 条消息（用于构造对话历史），按时间正序 */
export function getRecentMessages(sessionId: string, limit = 8): ChatMessage[] {
  const rows = getDb()
    .prepare(
      `SELECT * FROM (
         SELECT * FROM messages WHERE session_id = ? ORDER BY created_at DESC, id DESC LIMIT ?
       ) ORDER BY created_at ASC, id ASC`,
    )
    .all(sessionId, limit) as MessageRow[];
  return rows.map(rowToMessage);
}
