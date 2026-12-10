import { extractText as extractPdfText, getDocumentProxy } from "unpdf";
import { getExtension } from "@/lib/file-types";

/** Pull the plain text out of an uploaded file. */
export async function extractText(fileName: string, data: Uint8Array): Promise<string> {
  const extension = getExtension(fileName);

  if (extension === ".pdf") {
    const pdf = await getDocumentProxy(data);
    const { text } = await extractPdfText(pdf, { mergePages: true });
    return text;
  }

  if (extension === ".txt" || extension === ".md" || extension === ".markdown") {
    // TextDecoder strips a leading byte-order mark if there is one.
    return new TextDecoder("utf-8").decode(data);
  }

  throw new Error(`Unsupported file type "${extension || "none"}".`);
}
