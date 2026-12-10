/**
 * The contract every AI provider must follow.
 *
 * The rest of the app only talks to this interface, never to a vendor SDK
 * directly. To switch providers (e.g. Gemini -> OpenAI), write a new file
 * that implements AIProvider and change one line in ./index.ts.
 */

export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

/**
 * "document": text we store and search through (chunks of uploaded files).
 * "query":    a user's question we search with.
 * Some embedding models give better results when they know which is which.
 */
export type EmbeddingPurpose = "document" | "query";

export interface AIProvider {
  /** Turn texts into embeddings (one vector of EMBEDDING_DIMENSIONS numbers per text). */
  embed(texts: string[], purpose: EmbeddingPurpose): Promise<number[][]>;

  /** Generate an answer, yielding it piece by piece as it is written. */
  streamChat(options: { system: string; messages: ChatMessage[] }): AsyncIterable<string>;

  /** Generate a complete reply as JSON text (used for small, structured tasks). */
  completeJSON(options: { system: string; prompt: string }): Promise<string>;
}

/** Must match the vector(768) column in supabase/schema.sql. */
export const EMBEDDING_DIMENSIONS = 768;
