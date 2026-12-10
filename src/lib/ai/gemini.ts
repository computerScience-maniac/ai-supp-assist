import { GoogleGenAI } from "@google/genai";
import { EMBEDDING_DIMENSIONS, type AIProvider } from "./types";

/** Fast, inexpensive chat model with a free tier. */
const CHAT_MODEL = "gemini-3.5-flash-lite";

/**
 * Embedding model. Changing it means re-processing every stored document,
 * because embeddings from different models can't be compared.
 */
const EMBEDDING_MODEL = "gemini-embedding-001";

/** Max texts per embedding request, to stay within API limits. */
const EMBEDDING_BATCH_SIZE = 100;

export function createGeminiProvider(apiKey: string): AIProvider {
  const client = new GoogleGenAI({ apiKey });

  return {
    async embed(texts, purpose) {
      const vectors: number[][] = [];

      for (let i = 0; i < texts.length; i += EMBEDDING_BATCH_SIZE) {
        const batch = texts.slice(i, i + EMBEDDING_BATCH_SIZE);
        const response = await client.models.embedContent({
          model: EMBEDDING_MODEL,
          contents: batch,
          config: {
            outputDimensionality: EMBEDDING_DIMENSIONS,
            taskType: purpose === "document" ? "RETRIEVAL_DOCUMENT" : "RETRIEVAL_QUERY",
          },
        });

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

    async *streamChat({ system, messages }) {
      const stream = await client.models.generateContentStream({
        model: CHAT_MODEL,
        // Gemini calls the assistant role "model".
        contents: messages.map((m) => ({
          role: m.role === "assistant" ? "model" : "user",
          parts: [{ text: m.content }],
        })),
        config: {
          systemInstruction: system,
          temperature: 0.2, // low = factual and consistent, not creative
          maxOutputTokens: 1024,
        },
      });

      for await (const chunk of stream) {
        if (chunk.text) yield chunk.text;
      }
    },

    async completeJSON({ system, prompt }) {
      const response = await client.models.generateContent({
        model: CHAT_MODEL,
        contents: prompt,
        config: {
          systemInstruction: system,
          temperature: 0,
          maxOutputTokens: 512,
          responseMimeType: "application/json", // forces valid JSON output
        },
      });
      return response.text ?? "";
    },
  };
}
