import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { reportModelFailure, withFallback } from "./retry";
import { EMBEDDING_DIMENSIONS, type AIProvider, type ChatMessage } from "./types";

/**
 * Chat models, in order of preference. The first is fast, inexpensive and has a
 * free tier; the others are used only when it is overloaded or rate limited
 * (each model has its own capacity and quota).
 */
const CHAT_MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.5-flash"];

/**
 * Some fallback models "think" before answering, and thinking tokens count
 * against maxOutputTokens: without this, their answers can be cut off mid-sentence.
 */
const THINKING = { thinkingLevel: ThinkingLevel.MINIMAL };

/**
 * Embedding model. Changing it means re-processing every stored document,
 * because embeddings from different models can't be compared. So it has no
 * fallback: a busy embedding model is only retried.
 */
const EMBEDDING_MODEL = "gemini-embedding-001";
const EMBEDDING_ATTEMPTS = 3;

/** Max texts per embedding request, to stay within API limits. */
const EMBEDDING_BATCH_SIZE = 100;

/**
 * Gemini calls the assistant role "model". Consecutive messages from the same
 * side (e.g. a question whose answer failed, then a new one) become one turn.
 */
function toGeminiContents(messages: ChatMessage[]) {
  const contents: { role: "user" | "model"; parts: { text: string }[] }[] = [];
  for (const m of messages) {
    const role = m.role === "assistant" ? "model" : "user";
    const previous = contents[contents.length - 1];
    if (previous?.role === role) previous.parts.push({ text: m.content });
    else contents.push({ role, parts: [{ text: m.content }] });
  }
  return contents;
}

export function createGeminiProvider(apiKey: string): AIProvider {
  const client = new GoogleGenAI({ apiKey });

  return {
    async embed(texts, purpose) {
      const vectors: number[][] = [];

      for (let i = 0; i < texts.length; i += EMBEDDING_BATCH_SIZE) {
        const batch = texts.slice(i, i + EMBEDDING_BATCH_SIZE);
        const response = await withFallback(
          "embedding",
          [EMBEDDING_MODEL],
          (model, abortSignal) =>
            client.models.embedContent({
              model,
              contents: batch,
              config: {
                abortSignal,
                outputDimensionality: EMBEDDING_DIMENSIONS,
                taskType: purpose === "document" ? "RETRIEVAL_DOCUMENT" : "RETRIEVAL_QUERY",
              },
            }),
          { attemptsPerModel: EMBEDDING_ATTEMPTS, attemptTimeoutMs: 15_000 },
        );

        const embeddings = response.embeddings ?? [];
        if (embeddings.length !== batch.length) {
          throw new Error(`Expected ${batch.length} embeddings, got ${embeddings.length}.`);
        }
        for (const embedding of embeddings) {
          vectors.push(embedding.values ?? []);
        }
      }

      return vectors;
    },

    /**
     * Errors before the first piece arrives are retried here, falling back to
     * other models. An error after that is thrown to the caller, which has
     * already shown part of the answer and must decide what to do with it.
     */
    async *streamChat({ system, messages }) {
      const { model, chunks, first } = await withFallback("chat", CHAT_MODELS, async (model, abortSignal) => {
        const stream = await client.models.generateContentStream({
          model,
          contents: toGeminiContents(messages),
          config: {
            abortSignal, // only until the first piece arrives
            systemInstruction: system,
            temperature: 0.2, // low = factual and consistent, not creative
            maxOutputTokens: 2048,
            thinkingConfig: THINKING,
          },
        });
        const chunks = stream[Symbol.asyncIterator]();
        return { model, chunks, first: await chunks.next() };
      });

      try {
        for (let next = first; !next.done; next = await chunks.next()) {
          if (next.value.text) yield next.value.text;
        }
      } catch (err) {
        reportModelFailure(model, err);
        throw err;
      }
    },

    async completeJSON({ system, prompt }) {
      const response = await withFallback(
        "json",
        CHAT_MODELS,
        (model, abortSignal) =>
          client.models.generateContent({
            model,
            contents: prompt,
            config: {
              abortSignal,
              systemInstruction: system,
              temperature: 0,
              maxOutputTokens: 512,
              thinkingConfig: THINKING,
              responseMimeType: "application/json", // forces valid JSON output
            },
          }),
        // Small, quick tasks (like query planning) whose callers can do without: give up sooner.
        { attemptTimeoutMs: 5_000, budgetMs: 10_000 },
      );
      return response.text ?? "";
    },
  };
}
