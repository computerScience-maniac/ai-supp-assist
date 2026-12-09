/**
 * Checks that the AI wrapper works: embeddings and a streamed chat reply.
 *
 * Run with:  npm run check:ai
 */
import { loadEnvConfig } from "@next/env";
import { getAI, EMBEDDING_DIMENSIONS } from "@/lib/ai";

loadEnvConfig(process.cwd(), true, { info() {}, error() {} });

function cosineSimilarity(a: number[], b: number[]) {
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

async function main() {
  const ai = getAI();

  // 1. Embeddings: a question should be closer to a related sentence than to an unrelated one.
  const [refund, weather] = await ai.embed(
    ["Customers can get a full refund within 30 days of purchase.", "It is sunny in Lisbon today."],
    "document",
  );
  const [question] = await ai.embed(["Can I get my money back?"], "query");

  if (refund.length !== EMBEDDING_DIMENSIONS) {
    throw new Error(`Expected ${EMBEDDING_DIMENSIONS} dimensions, got ${refund.length}.`);
  }
  const related = cosineSimilarity(question, refund);
  const unrelated = cosineSimilarity(question, weather);
  console.log(`✓ embeddings work (${refund.length} dimensions)`);
  console.log(`  "Can I get my money back?" vs refund sentence:  ${related.toFixed(3)}`);
  console.log(`  "Can I get my money back?" vs weather sentence: ${unrelated.toFixed(3)}`);
  if (related <= unrelated) throw new Error("Related text should score higher than unrelated text.");
  console.log("✓ related text scores higher than unrelated text");

  // 2. Streamed chat reply, printed piece by piece.
  console.log("\nStreaming a chat reply:");
  process.stdout.write("  ");
  let pieces = 0;
  for await (const piece of ai.streamChat({
    system: "You are a concise assistant. Answer in one short sentence.",
    messages: [{ role: "user", content: "What is a web hosting provider?" }],
  })) {
    process.stdout.write(piece);
    pieces++;
  }
  console.log(`\n✓ chat streaming works (${pieces} pieces received)`);

  console.log("\nAI wrapper is ready.");
}

main().catch((err) => {
  console.error(`\n✗ ${err instanceof Error ? err.message : err}`);
  console.error("  Check GEMINI_API_KEY in .env.local.");
  process.exit(1);
});
