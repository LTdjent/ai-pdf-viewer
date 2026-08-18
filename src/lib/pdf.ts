import { getDocumentProxy, extractText } from "unpdf";

export interface ExtractedPdf {
  totalPages: number;
  text: string;
}

/**
 * 从 PDF 字节流中提取全文（按页合并），用于"整篇提问"与构建上下文。
 * 提取失败时抛出错误，由调用方处理。
 */
export async function extractPdfText(data: Uint8Array): Promise<ExtractedPdf> {
  const proxy = await getDocumentProxy(data);
  const { totalPages, text } = await extractText(proxy, { mergePages: true });
  return { totalPages, text };
}
