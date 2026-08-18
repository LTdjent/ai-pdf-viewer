<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# AI 文献阅读 (ai-pdf-viewer)

Self-hostable Next.js 16 web app: upload text-based PDFs, select a passage or ask about the whole paper against an OpenAI-compatible LLM. Local single-user, no auth. UI strings and code comments are in Chinese (zh-CN); identifiers are in English.

## Commands

- `npm run dev` — dev server on http://localhost:3000
- `npm run build` — production build (also typechecks; there is no separate typecheck script)
- `npm run start` — serve the production build
- `npm run lint` — eslint (must pass before submitting)

No test runner is configured.

## Architecture & layer rules

- `src/lib/*` is **server-only** — it uses `node:fs`, `node:crypto`, `better-sqlite3`, `openai`, and `unpdf`. Never import `src/lib` into a client component.
- `src/types/index.ts` is the **only** module safe to import from both server and client. Keep shared request/response/SSE shapes here.
- `src/app/api/**/route.ts` — Route Handlers. Every one sets `export const runtime = "nodejs"` (not Edge) because they rely on Node native APIs and better-sqlite3. Upload uses `maxDuration = 60`, chat uses `maxDuration = 120`.
- `src/app/read/[id]/page.tsx` — server component that reads from the DB and renders `ReadClient`; `dynamic = "force-dynamic"`. Reads `searchParams.s` to select the current session.
- `src/components/*` — client components (`"use client"`).
- A document may have **multiple sessions** (`sessions` table, scoped by `doc_id`). Each chat message belongs to a session (`messages.session_id`), not directly to a document. The current session is tracked via the `/read/[id]?s=[sessionId]` query param; switching sessions does **not** remount the PDF viewer. `ReadClient` keys `ChatPanel` by session id so its local state resets on switch.
- Persistent runtime data lives in `data/` (gitignored): `data/index.db` (SQLite, WAL mode) and `data/pdfs/<uuid>.pdf`. Created on demand — never commit it. The DB auto-migrates on first access (`migrate()` in `src/lib/db.ts`); the old `messages.doc_id` schema is migrated to `messages.session_id`, backfilling one "已有对话" session per document that had existing messages.

## Conventions

- Path alias `@/*` → `./src/*`. Colocated component imports use `./`; cross-folder imports use `@/`.
- Next.js 16 async APIs: `params` in dynamic routes and pages is a `Promise` — `await` it. This Next.js version differs from training data; heed the rules block above and check `node_modules/next/dist/docs/` before writing framework code.
- IDs are UUIDv4 via `newId()`; timestamps are ISO via `nowIso()` (both in `src/lib/util.ts`).
- Validate every `[id]` path input with `isUuid()` to prevent path traversal.
- API errors return `{ error: string }` with an appropriate HTTP status. Strip server-only fields (`filename`, `full_text`) before returning `DocumentMeta` to the browser — `filename` is server-only.
- SSE protocol: `ChatStreamEvent` (`delta | done | error`) defined in `src/types/index.ts`; encode frames with `sseData()`. The client inserts optimistic messages with temp ids, then replaces them with the real id from the `done` event.
- react-pdf is loaded via `next/dynamic({ ssr: false })` and uses a locally bundled pdfjs worker (no CDN). Markdown is rendered with react-markdown + remark-gfm + rehype-highlight (github-dark theme).
- Styling: Tailwind v4, neutral palette with blue accents. Geist fonts.

## Environment

Copy `.env.local.example` → `.env.local` (gitignored). Required: `LLM_BASE_URL` (OpenAI-compatible base URL **without** the `/chat/completions` suffix), `LLM_API_KEY`, `LLM_MODEL`. Optional: `LLM_SYSTEM_PROMPT`. Credentials are server-side only — never expose them to the browser.

## Gotchas

- Only **text-based** PDFs are supported; scanned/image PDFs fail text extraction and return 422.
- Upload limit is 50 MB. In the upload route the file bytes are copied into a `Buffer` before extraction so pdfjs can't detach the underlying ArrayBuffer and leave a 0-byte file on disk.
- Full text is clamped to 120,000 chars (`MAX_FULL_TEXT_CHARS` in `src/lib/prompts.ts`) before being sent to the LLM.
- Deleting a document also `unlink`s its PDF file (best-effort; the DB row is removed regardless).
- The Next.js agent-rules block at the top of this file is re-added by `next dev` — don't strip it from a diff; commit it to keep the tree clean.
