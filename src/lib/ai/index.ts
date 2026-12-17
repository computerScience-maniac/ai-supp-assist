import "server-only";
import { createGeminiProvider } from "./gemini";
import type { AIProvider } from "./types";

export type { AIProvider, ChatMessage, EmbeddingPurpose } from "./types";
export { EMBEDDING_DIMENSIONS } from "./types";
export { AIQuotaError, AIUnavailableError, backoffDelay, isAIBusyError, isAIQuotaError, isTransientError, onModelUsed, parseJSONWithRetry, sleep, type ModelUse } from "./retry";

let provider: AIProvider | undefined;

/**
 * Returns the app's AI provider. This is the only place that decides which
 * vendor we use: to switch, return a different implementation here.
 */
export function getAI(): AIProvider {
  if (!provider) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new Error("Missing GEMINI_API_KEY environment variable.");
    provider = createGeminiProvider(apiKey);
  }
  return provider;
}
