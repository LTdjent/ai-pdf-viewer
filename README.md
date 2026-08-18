# AI 文献阅读

> Upload text-based PDFs and ask an LLM questions about a selected passage or the whole paper. A self-hostable Next.js web app.

上传文字版 PDF，在网页中选中内容或对整篇向 AI 提问的 Web 应用。所有 PDF 与对话记录都保存在你自己的服务器上。

## 功能特性

- 📖 左侧 PDF 阅读器，支持文字选中、翻页、缩放
- 💬 右侧 AI 对话面板，回答采用流式输出（SSE）逐字呈现
- 🎯 选中 PDF 文字后可"针对选中内容提问"，也可直接"对整篇文献提问"
- 💾 上传的 PDF 与对话记录持久化保存在本地（刷新 / 重启后仍在）
- 🔌 兼容任意 OpenAI 协议的 LLM 服务（智谱 GLM / DeepSeek / OpenAI 等），只需改 3 个环境变量
- 🔒 API 密钥仅保存在服务端，不会暴露给浏览器

## 技术栈

| 层 | 技术 |
|---|---|
| 全栈框架 | Next.js 16（App Router）+ TypeScript + Tailwind v4 |
| PDF 渲染 | react-pdf（基于 pdfjs-dist，MIT） |
| PDF 全文提取 | unpdf（服务端，基于 pdfjs） |
| 持久化 | SQLite via better-sqlite3 |
| LLM | openai SDK，`baseURL` 可覆盖，兼容智谱 GLM / DeepSeek / OpenAI 等 |
| 流式 | Route Handler 返回 `text/event-stream` |

## 环境要求

- Node.js ≥ 20（开发于 Node 24）

## 快速开始

1. 克隆仓库

```bash
git clone https://github.com/LTdjent/ai-pdf-viewer.git
cd ai-pdf-viewer
```

2. 安装依赖（`better-sqlite3` 会自动编译或取预编译包）

```bash
npm install
```

3. 配置 LLM 凭据——复制环境变量模板并编辑：

```bash
cp .env.local.example .env.local
```

编辑 `.env.local`：

```
LLM_BASE_URL=OpenAI Chat Completions兼容API地址（不含/chat/completions后缀）
LLM_API_KEY=你的密钥
LLM_MODEL=模型
```

常用服务商配置：

| 服务商 | LLM_BASE_URL | 模型示例 |
|---|---|---|
| DeepSeek | `https://api.deepseek.com` | `deepseek-v4-flash` |
| OpenAI | `https://api.openai.com/v1` | `gpt-4o-mini` |

> 密钥仅保存在服务端（`.env.local`，已加入 `.gitignore`），不会暴露给浏览器。

4. 启动App，访问 http://localhost:3000

```bash
npm run build
npm run start
```

启动开发者服务器：
```bash
npm run dev
```

## 使用流程

1. 打开首页，点击"上传 PDF"选择文字版 PDF（≤ 50MB）
2. 上传成功后文献出现在"文献库"中，点击进入阅读页
3. 左侧浏览 PDF，用鼠标选中一段文字 → 右侧出现"已选中片段"提示
4. 在右侧输入框输入问题，回车发送：
   - 有选中片段时，默认"针对选中内容提问"（选区片段 + 全文一并送入 LLM）
   - 取消选区后，则"对整篇文献提问"（全文 + 问题）
5. 关闭浏览器后再次打开，文献与历史对话依旧存在

## 注意事项与限制

- 仅支持**文字版** PDF；扫描版（图片型）PDF 无法提取文字与选中，会提示失败。如需支持，可加装 `tesseract-ocr`。
- 单篇文献全文会直接拼入 LLM 上下文（默认截断至约 12 万字符）。现代 128K+ 上下文模型可覆盖绝大多数论文；超长文献会被截断并在提示中说明。
- 本应用定位为**本地单用户**，未做登录鉴权；如需多用户需自行扩展。
- 删除文献会同时删除其 PDF 文件与全部聊天记录。

## 贡献

欢迎提 Issue 或 PR。提交前请确保 `npm run lint` 通过。
