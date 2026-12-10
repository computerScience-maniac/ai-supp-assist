/**
 * Measures search quality, to choose the similarity threshold.
 *
 * Run with:  npm run eval:retrieval
 *
 * For every test question it prints the best match and its similarity score.
 * It searches with the raw question (no query planning), to measure the embeddings alone.
 * A good threshold sits above the off-topic scores and below the scores of
 * questions the documents do answer.
 */
import { loadEnvConfig } from "@next/env";
import { searchChunks } from "@/lib/retrieval";
import { RETRIEVAL_GROUPS } from "./eval-questions";

type RetrievalQuestion = { question: string; expect: string | null };

loadEnvConfig(process.cwd(), true, { info() {}, error() {} });

async function topMatches(questions: RetrievalQuestion[], label: string) {
  console.log(`\n${label}`);
  const scores: number[] = [];
  for (const q of questions) {
    const matches = await searchChunks(q.question, { count: 3, minSimilarity: 0 });
    const top = matches[0];
    const hit = q.expect ? matches.some((m) => m.documentName === q.expect) : null;
    scores.push(top?.similarity ?? 0);
    const mark = hit === null ? " " : hit ? "✓" : "✗";
    console.log(
      `  ${top?.similarity.toFixed(3) ?? "-----"}  ${mark} ${q.question.slice(0, 72).padEnd(72)} → ${top?.documentName ?? "nothing"}`,
    );
  }
  return scores;
}

function summary(label: string, scores: number[]) {
  const sorted = [...scores].sort((a, b) => a - b);
  console.log(`  ${label.padEnd(24)} min ${sorted[0].toFixed(3)}  max ${sorted[sorted.length - 1].toFixed(3)}`);
}

async function main() {
  const answerable = await topMatches(RETRIEVAL_GROUPS.answerable, "ANSWERABLE  (✓ = expected document is in the top 3)");
  const related = await topMatches(RETRIEVAL_GROUPS.notInDocs, "NOT IN DOCS, but hosting-related");
  const unrelated = await topMatches(RETRIEVAL_GROUPS.offTopic, "OFF-TOPIC");

  console.log("\nTop similarity per group:");
  summary("answerable", answerable);
  summary("not in docs (related)", related);
  summary("off-topic", unrelated);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
