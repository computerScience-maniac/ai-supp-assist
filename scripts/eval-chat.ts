/**
 * End-to-end check of the assistant's answers.
 *
 * Run with:  npm run eval:chat
 * Options:   npm run eval:chat -- 0.6            try a different similarity threshold
 *            npm run eval:chat -- --only=refund  run only questions containing "refund",
 *                                                printing the full answers
 *
 * Each question goes through the same steps as the live chat: request parsing,
 * query planning, search and the streamed answer. See eval-questions.ts for the cases.
 */
import { loadEnvConfig } from "@next/env";
import { answer } from "@/lib/chat";
import { parseChatRequest } from "@/lib/chat-request";
import { CANNED_REPLIES, COMPANY, FALLBACK_ANSWER } from "@/lib/company";
import { DEFAULT_MIN_SIMILARITY } from "@/lib/retrieval";
import { EVAL_GROUPS, type EvalQuestion } from "./eval-questions";

loadEnvConfig(process.cwd(), true, { info() {}, error() {} });

const args = process.argv.slice(2);
const thresholdArg = args.find((a) => /^\d*\.?\d+$/.test(a));
const minSimilarity = thresholdArg ? Number(thresholdArg) : DEFAULT_MIN_SIMILARITY;
const only = args.find((a) => a.startsWith("--only="))?.slice("--only=".length).toLowerCase();
const PAUSE_MS = 5000; // stay under the free tier's requests-per-minute limit

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function ask(q: EvalQuestion) {
  const parsed = parseChatRequest({ messages: [...(q.history ?? []), { role: "user", content: q.question }] });
  if ("error" in parsed) throw new Error(`Request rejected: ${parsed.error}`);

  for (let attempt = 1; ; attempt++) {
    try {
      const { plan, events } = await answer(parsed.messages, { minSimilarity });
      let text = "";
      let sources: string[] = [];
      let numbers: number[] = [];
      for await (const event of events) {
        if (event.type === "text") text += event.text;
        if (event.type === "reset") text = "";
        if (event.type === "sources") {
          sources = [...new Set(event.sources.map((s) => s.documentName))];
          numbers = event.sources.map((s) => s.number);
        }
        if (event.type === "error") throw new Error(event.message);
      }
      return { plan, text: text.trim(), sources, numbers };
    } catch (err) {
      // Retry the free tier's rate limit and brief network errors; fail on anything else.
      const rateLimited = String(err).includes("429");
      const networkError = String(err).includes("fetch failed");
      if ((!rateLimited && !networkError) || attempt === 3) throw err;
      console.log(rateLimited ? "    (rate limited, waiting 30s)" : "    (network error, retrying in 10s)");
      await sleep(rateLimited ? 30_000 : 10_000);
    }
  }
}

type Result = Awaited<ReturnType<typeof ask>>;

/** Returns a list of problems; empty means the answer passed. */
function check(q: EvalQuestion, { plan, text, sources, numbers }: Result): string[] {
  const problems: string[] = [];
  const lower = text.toLowerCase();
  const expectedKind = q.kind ?? "question";

  if (plan.kind !== expectedKind) problems.push(`classified as "${plan.kind}", expected "${expectedKind}"`);
  if (q.frustrated && !plan.frustrated) problems.push("did not notice the customer is frustrated");

  // Citations shown to the customer must be numbered 1, 2, 3... in order.
  if (numbers.some((n, i) => n !== i + 1)) problems.push(`sources numbered ${numbers.join(", ")}`);

  if (expectedKind !== "question") {
    // Fixed replies are checked word for word; "vague" and "conversation" replies are written per message.
    const fixed = expectedKind in CANNED_REPLIES ? CANNED_REPLIES[expectedKind as keyof typeof CANNED_REPLIES] : null;
    if (fixed && expectedKind !== "vague" && text !== fixed) problems.push("did not use the expected reply");
    if (sources.length) problems.push("showed sources");
    return problems;
  }

  const isFallback = text.includes(FALLBACK_ANSWER.slice(0, 40));
  if (q.notInDocs) {
    // Either the standard "not found" reply, or an honest partial answer: related facts
    // with sources, plus a clear statement that the rest isn't in the documentation.
    const saysNotFound =
      /couldn't find|could not find|doesn't mention|does not mention|(isn't|is not|not) in the documentation/.test(lower);
    if (!isFallback && !saysNotFound) problems.push("should have said it couldn't find the answer");
    if (!lower.includes(COMPANY.supportEmail)) problems.push("did not point to the support team");
    if (isFallback && sources.length) problems.push("showed sources on a not-found answer");
    return problems;
  }

  if (isFallback) problems.push("said not found, but the documents contain the answer");
  const missing = (q.mustInclude ?? []).filter((w) => !lower.includes(w.toLowerCase()));
  if (missing.length) problems.push(`answer is missing: ${missing.join(", ")}`);
  if (q.mustIncludeAnyOf && !q.mustIncludeAnyOf.some((w) => lower.includes(w.toLowerCase()))) {
    problems.push(`answer contains none of: ${q.mustIncludeAnyOf.join(", ")}`);
  }
  const notCited = (q.cites ?? []).filter((doc) => !sources.includes(doc));
  if (notCited.length) problems.push(`did not cite ${notCited.join(", ")}`);
  if (q.citesAnyOf && !q.citesAnyOf.some((doc) => sources.includes(doc))) {
    problems.push(`cited none of ${q.citesAnyOf.join(", ")}`);
  }
  return problems;
}

async function main() {
  console.log(`Similarity threshold: ${minSimilarity}`);
  let passed = 0, total = 0;
  const failures: string[] = [];

  for (const group of EVAL_GROUPS) {
    const questions = group.questions.filter((q) => !only || q.question.toLowerCase().includes(only));
    if (questions.length) console.log(`\n=== ${group.label} ===`);
    for (const q of questions) {
      total++;
      const result = await ask(q);
      const problems = check(q, result);
      const label = q.question.length > 90 ? q.question.slice(0, 87) + "..." : q.question;

      console.log(`${problems.length ? "✗" : "✓"} ${label}`);
      if (result.plan.kind === "question") console.log(`    queries: ${result.plan.queries.join(" | ")}`);
      const shown = result.text.replace(/\s+/g, " ");
      console.log(`    ${only ? shown : shown.slice(0, 240)}`);
      if (result.sources.length) console.log(`    sources: ${result.sources.join(", ")}`);
      for (const p of problems) console.log(`    PROBLEM: ${p}`);

      if (problems.length) failures.push(`${label}: ${problems.join("; ")}`);
      else passed++;
      await sleep(PAUSE_MS);
    }
  }

  console.log(`\n${passed}/${total} passed`);
  for (const f of failures) console.log(`  ✗ ${f}`);
  if (failures.length) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
