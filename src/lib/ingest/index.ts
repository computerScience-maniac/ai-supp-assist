import "server-only";
import { getAI } from "@/lib/ai";
import { getSupabase } from "@/lib/supabase";
import { splitIntoChunks } from "./chunk";
import { extractText } from "./extract";

/**
 * The ingestion pipeline for one uploaded file:
 *   extract text -> split into chunks -> create embeddings -> store -> mark "ready".
 *
 * Any error marks the document "failed" with a readable reason, so it never
 * stays stuck in "processing" because of a bad file.
 */
export async function processDocument(documentId: string, fileName: string, data: Uint8Array) {
  const supabase = getSupabase();

  try {
    const text = await extractText(fileName, data);
    if (!text.trim()) {
      throw new Error("No text found in this file. Scanned (image-only) PDFs are not supported.");
    }

    const chunks = splitIntoChunks(text);
    const embeddings = await getAI().embed(chunks, "document");

    // Remove chunks from any earlier attempt, so re-processing never duplicates them.
    await supabase.from("chunks").delete().eq("document_id", documentId);

    const { error: insertError } = await supabase.from("chunks").insert(
      chunks.map((content, index) => ({
        document_id: documentId,
        chunk_index: index,
        content,
        embedding: JSON.stringify(embeddings[index]),
      })),
    );
    if (insertError) throw new Error(`Could not save chunks: ${insertError.message}`);

    await updateDocument(documentId, { status: "ready", error: null, chunk_count: chunks.length });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`Processing failed for "${fileName}":`, message);
    await updateDocument(documentId, { status: "failed", error: message.slice(0, 500) });
  }
}

async function updateDocument(
  documentId: string,
  fields: { status: "ready" | "failed"; error: string | null; chunk_count?: number },
) {
  const { error } = await getSupabase().from("documents").update(fields).eq("id", documentId);
  if (error) console.error(`Could not update document ${documentId}:`, error.message);
}
