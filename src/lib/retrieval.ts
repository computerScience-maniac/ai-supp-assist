import "server-only";
import { getAI } from "@/lib/ai";
import { getSupabase } from "@/lib/supabase";

export type RetrievedChunk = {
  id: number;
  documentId: string;
  documentName: string;
  content: string;
  similarity: number;
};

export type SearchOptions = {
  /** How many chunks to return at most, per query. */
  count?: number;
  /** Chunks less similar than this are ignored. */
  minSimilarity?: number;
};

/**
 * Passages per query. Chunks are small (usually one section, ~400 characters), so 8
 * passages give the model enough context, e.g. a plan comparison plus the add-ons list.
 */
export const DEFAULT_MATCH_COUNT = 8;
/** Per query when a message has several questions, and the overall upper limit. */
const MULTI_QUERY_MATCH_COUNT = 5;
export const MAX_TOTAL_PASSAGES = 10;
/**
 * Tuned with `npm run eval:retrieval` and `npm run eval:chat` on the Northwind documents
 * (raw questions, heading-based chunks):
 * - questions the documents answer scored 0.61 to 0.76
 * - off-topic questions scored 0.53 to 0.58 (most are caught earlier by the query planner)
 * - hosting questions the documents DON'T answer scored 0.62 to 0.67, the same range
 *   as real answers, so the score alone can't catch them; the model's instructions do.
 * 0.55 stays safely below every real question: dropping a real answer is worse than
 * letting an off-topic message through to the model, which then declines it.
 * Re-run both evals if you change documents, chunking or the embedding model.
 */
export const DEFAULT_MIN_SIMILARITY = 0.55;

/** Find the document chunks most related to a question. */
export async function searchChunks(question: string, options: SearchOptions = {}): Promise<RetrievedChunk[]> {
  const [results] = await searchEach([question], options);
  return results;
}

/**
 * Search several queries (e.g. the parts of a multi-part question) and merge the results.
 * Results are interleaved (best of query 1, best of query 2, second of query 1, ...)
 * so every part of the question gets passages, without duplicates.
 */
export async function searchQueries(queries: string[], options: SearchOptions = {}): Promise<RetrievedChunk[]> {
  const perQuery = await searchEach(queries, {
    ...options,
    count: options.count ?? (queries.length > 1 ? MULTI_QUERY_MATCH_COUNT : DEFAULT_MATCH_COUNT),
  });

  // Keyed by text, not id: the same passage stored twice (e.g. a document uploaded again) is used once.
  const merged = new Map<string, RetrievedChunk>();
  const longest = Math.max(...perQuery.map((r) => r.length));
  for (let rank = 0; rank < longest && merged.size < MAX_TOTAL_PASSAGES; rank++) {
    for (const results of perQuery) {
      const chunk = results[rank];
      if (chunk && !merged.has(chunk.content) && merged.size < MAX_TOTAL_PASSAGES) merged.set(chunk.content, chunk);
    }
  }
  return [...merged.values()];
}

/** One embedding request for all queries, then one database search per query (in parallel). */
async function searchEach(
  queries: string[],
  { count = DEFAULT_MATCH_COUNT, minSimilarity = DEFAULT_MIN_SIMILARITY }: SearchOptions,
): Promise<RetrievedChunk[][]> {
  const embeddings = await getAI().embed(queries, "query");

  return Promise.all(
    embeddings.map(async (embedding) => {
      const { data, error } = await getSupabase().rpc("match_chunks", {
        query_embedding: JSON.stringify(embedding),
        match_count: count,
        min_similarity: minSimilarity,
      });
      if (error) throw new Error(`Search failed: ${error.message}`);

      return (data ?? []).map((row: Record<string, unknown>) => ({
        id: Number(row.id),
        documentId: String(row.document_id),
        documentName: String(row.document_name),
        content: String(row.content),
        similarity: Number(row.similarity),
      }));
    }),
  );
}
