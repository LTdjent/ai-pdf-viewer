import OpenAI from "openai";
import type { ChatCompletionMessageParam } from "openai/resources/chat/completions";

export interface LlmConfig {
  baseURL: string;
  apiKey: string;
  model: string;
}

/**
 * 读取 LLM 配置。未配置时返回明确的错误信息而非静默失败。
 */
export function getLlmConfig(): { config: LlmConfig } | { error: string } {
  const baseURL = process.env.LLM_BASE_URL?.trim();
  const apiKey = process.env.LLM_API_KEY?.trim();
  const model = process.env.LLM_MODEL?.trim();
  if (!baseURL || !apiKey || !model) {
    return {
      error:
        "未配置 LLM。请在项目根目录的 .env.local 中设置 LLM_BASE_URL、LLM_API_KEY、LLM_MODEL（可参考 .env.local.example）。",
    };
  }
  return { config: { baseURL, apiKey, model } };
}

let _client: OpenAI | null = null;

function getClient(config: LlmConfig): OpenAI {
  if (!_client) {
    _client = new OpenAI({ baseURL: config.baseURL, apiKey: config.apiKey });
  }
  return _client;
}

/**
 * 流式调用 LLM。逐个 yield 文本增量。
 * 失败时抛出 Error，由调用方捕获并写入 SSE error 事件。
 */
export async function* streamChat(
  config: LlmConfig,
  messages: ChatCompletionMessageParam[],
): AsyncGenerator<string, void, unknown> {
  const client = getClient(config);
  const stream = await client.chat.completions.create({
    model: config.model,
    messages,
    stream: true,
  });
  for await (const chunk of stream) {
    const delta = chunk.choices?.[0]?.delta?.content;
    if (delta) yield delta;
  }
}
