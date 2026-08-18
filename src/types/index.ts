// 服务端与前端共享的类型定义

/** 文献库中的一篇 PDF 文档（不含全文，列表/详情用） */
export interface DocumentMeta {
  id: string;
  originalName: string;
  /** 磁盘上的文件名（uuid.pdf），仅服务端使用，不返回给前端 */
  filename?: string;
  pages: number;
  sizeBytes: number;
  uploadedAt: string;
}

/** 一篇文档下的一个会话 */
export interface Session {
  id: string;
  docId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

/** 聊天消息 */
export interface ChatMessage {
  id: string;
  sessionId: string;
  role: "user" | "assistant";
  content: string;
  /** 用户消息引用的选中片段（assistant 消息为 null） */
  selection: string | null;
  createdAt: string;
}

/** /api/chat 请求体 */
export interface ChatRequest {
  sessionId: string;
  question: string;
  /** 选区模式时提供；整篇提问时为 null/undefined */
  selection?: string | null;
}

/** /api/chat 响应中的流式事件（SSE data 字段的 JSON） */
export type ChatStreamEvent =
  | { type: "delta"; content: string }
  | { type: "done"; messageId: string }
  | { type: "error"; message: string };

/** /api/upload 响应 */
export interface UploadResponse {
  document: DocumentMeta;
}

/** API 统一错误响应 */
export interface ApiError {
  error: string;
}
