/**
 * End-to-end check of the assistant's answers.
 *
 * Run with:  npm run eval:chat
 * Options:   npm run eval:chat -- 0.6            try a different similarity threshold
 *            npm run eval:chat -- --only=refund  run only questions containing "refund",
 *                                                printing the full answers
 *            npm run eval:chat -- --group=calc,complete
 *                                                run only the groups whose label starts
 *                                                with one of these (case-insensitive)
 *
 * Each question goes through the same steps as the live chat: request parsing,
 * query planning, search and the streamed answer. See eval-questions.ts for the cases.
 *
 * For each question the report shows which model did each step; "(BACKUP)"
 * marks a fallback model, used when the preferred one was busy. A failed
 * question's answer is printed in full.
 *
 * Each answer written from the documents also gets a number check: numbers
 * found in none of its sources are listed ("numbers:" line and a summary at
 * the end). For now this is reported only, not scored.
 *
 * When Gemini is overloaded or rate limited, a question is retried after a
 * wait (RETRY_WAITS_MS). If it still can't be answered, or the daily quota is
 * used up, the question is reported as "not run" (not as failed) and the run
 * goes on. Exit code: 1 if any question failed, 2 if none failed but some
 * were not run, 0 if all passed.
 */
import { loadEnvConfig } from "@next/env";
import { isAIBusyError, isAIQuotaError, onModelUsed, type ModelUse } from "@/lib/ai";
import { describeCalculation } from "@/lib/calculator";
import { answer } from "@/lib/chat";
import { parseChatRequest } from "@/lib/chat-request";
import { CANNED_REPLIES, COMPANY, FALLBACK_ANSWER } from "@/lib/company";
import type { NumberCheck } from "@/lib/number-check";
import type { AIFailure } from "@/lib/query-planner";
import { DEFAULT_MIN_SIMILARITY } from "@/lib/retrieval";
import { EVAL_GROUPS, type EvalQuestion } from "./eval-questions";

loadEnvConfig(process.cwd(), true, { info() {}, error() {} });

const args = process.argv.slice(2);
const thresholdArg = args.find((a) => /^\d*\.?\d+$/.test(a));
const minSimilarity = thresholdArg ? Number(thresholdArg) : DEFAULT_MIN_SIMILARITY;
const only = args.find((a) => a.startsWith("--only="))?.slice("--only=".length).toLowerCase();
const groups = args
  .find((a) => a.startsWith("--group="))
  ?.slice("--group=".length)
  .toLowerCase()
  .split(",")
  .map((g) => g.trim())
  .filter(Boolean);
const PAUSE_MS = 5000; // stay under the free tier's requests-per-minute limit
/** Waits before each retry when Gemini is overloaded or rate limited. */
const RETRY_WAITS_MS = [30_000, 60_000, 120_000];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The question couldn't be answered normally because of Gemini, not because of the assistant. */
class NotRunError extends Error {
  constructor(readonly failure: AIFailure, detail: string) {
    super(detail);
  }
}

/** Why an error means "Gemini couldn't answer" (null: a real error in the assistant). */
function aiFailure(err: unknown): AIFailure | null {
  if (err instanceof NotRunError) return err.failure;
  if (isAIQuotaError(err)) return "quota";
  if (isAIBusyError(err)) return "unavailable";
  return null;
}

const FAILURE_TEXT: Record<AIFailure, string> = {
  quota: "daily Gemini quota used up",
  unavailable: "Gemini overloaded, rate limited or not responding",
};

/**
 * Asks one question. Retries while Gemini is overloaded or rate limited; then
 * throws NotRunError. Also when a step silently fell back because Gemini didn't
 * answer (query planning, calculations): such an answer isn't representative.
 */
async function ask(q: EvalQuestion) {
  const parsed = parseChatRequest({ messages: [...(q.history ?? []), { role: "user", content: q.question }] });
  if ("error" in parsed) throw new Error(`Request rejected: ${parsed.error}`);

  for (let retry = 0; ; retry++) {
    // The models that answered this attempt (a retry starts the list over).
    const models: ModelUse[] = [];
    onModelUsed((use) => models.push(use));
    let numberCheck: NumberCheck | undefined;
    try {
      const { plan, calculations = [], calculationsFailed, events } = await answer(parsed.messages, {
        minSimilarity,
        onNumberCheck: (check) => (numberCheck = check),
      });
      if (plan.plannerFailed) throw new NotRunError(plan.plannerFailed, "query planning got no answer from Gemini");
      if (calculationsFailed) throw new NotRunError(calculationsFailed, "the calculation step got no answer from Gemini");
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
      return { plan, calculations, models, numberCheck, text: text.trim(), sources, numbers };
    } catch (err) {
      const failure = aiFailure(err);
      if (!failure) throw err;
      const detail = err instanceof NotRunError ? err.message : FAILURE_TEXT[failure];
      // Waiting doesn't bring back a used-up daily quota.
      if (failure === "quota" || retry >= RETRY_WAITS_MS.length) throw new NotRunError(failure, detail);
      const wait = RETRY_WAITS_MS[retry];
      console.log(`    (${detail}; retry ${retry + 1}/${RETRY_WAITS_MS.length} in ${wait / 1000}s)`);
      await sleep(wait);
    }
  }
}

type Result = Awaited<ReturnType<typeof ask>>;

/** " [backup model: ...]" when a fallback model did any step, else "". */
function backupNote(result: Result): string {
  const backups = result.models.filter((m) => m.backup && m.task !== "embedding").map((m) => m.model);
  return backups.length ? ` [backup model: ${[...new Set(backups)].join(", ")}]` : "";
}

/**
 * Which model did each step, e.g. "plan gemini-3.5-flash-lite · answer gemini-3.5-flash (BACKUP)".
 * The first JSON call is query planning, later ones the calculation step.
 */
function describeModels(models: ModelUse[]): string {
  let jsonCalls = 0;
  const steps = models
    .filter((m) => m.task !== "embedding")
    .map((m) => {
      const step = m.task === "chat" ? "answer" : m.task === "json" ? (jsonCalls++ === 0 ? "plan" : "calc") : m.task;
      return `${step} ${m.model}${m.backup ? " (BACKUP)" : ""}`;
    });
  return steps.length ? steps.join(" · ") : "none (no AI call)";
}

/** Returns a list of problems; empty means the answer passed. */
function check(q: EvalQuestion, { plan, calculations, text, sources, numbers }: Result): string[] {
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
  if (q.calculates && !plan.needsCalculation) problems.push("planner did not flag the question as needing a calculation");
  if (q.calculates && calculations.length === 0) problems.push("no calculation was computed in code");
  const forbidden = (q.mustNotInclude ?? []).filter((w) => lower.includes(w.toLowerCase()));
  if (forbidden.length) problems.push(`answer must not contain: ${forbidden.join(", ")}`);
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
  const notRun: string[] = [];
  /** Answers with numbers found in none of their sources (log-only: not scored). */
  const flagged: string[] = [];

  const selected = EVAL_GROUPS.filter((g) => !groups || groups.some((prefix) => g.label.toLowerCase().startsWith(prefix)));
  if (groups && selected.length === 0) throw new Error(`No group label starts with: ${groups.join(", ")}`);

  for (const group of selected) {
    const questions = group.questions.filter((q) => !only || q.question.toLowerCase().includes(only));
    if (questions.length) console.log(`\n=== ${group.label} ===`);
    for (const q of questions) {
      total++;
      const label = q.question.length > 90 ? q.question.slice(0, 87) + "..." : q.question;

      let result: Result;
      try {
        result = await ask(q);
      } catch (err) {
        if (err instanceof NotRunError) {
          console.log(`– ${label}\n    NOT RUN: ${err.message}`);
          notRun.push(`${label}: ${err.message}`);
        } else {
          // A real error in the assistant: that question failed; go on with the others.
          console.log(`✗ ${label}\n    ERROR: ${err instanceof Error ? err.message : String(err)}`);
          failures.push(`${label}: error: ${err instanceof Error ? err.message : String(err)}`);
        }
        // Quota errors come back at once; no need to pause before the next question.
        if (!(err instanceof NotRunError && err.failure === "quota")) await sleep(PAUSE_MS);
        continue;
      }
      const problems = check(q, result);

      console.log(`${problems.length ? "✗" : "✓"} ${label}`);
      if (result.plan.kind === "question") console.log(`    queries: ${result.plan.queries.join(" | ")}`);
      for (const c of result.calculations) console.log(`    calc: ${describeCalculation(c)}`);
      console.log(`    models: ${describeModels(result.models)}`);
      const unverified = result.numberCheck?.unverified ?? [];
      if (result.numberCheck) {
        console.log(`    numbers: ${result.numberCheck.checked} checked${unverified.length ? `, NOT IN SOURCES: ${unverified.map((n) => `${n.text} ("…${n.context}…")`).join("; ")}` : ""}`);
      }
      if (unverified.length) flagged.push(`${label}: ${unverified.map((n) => n.text).join(", ")}${backupNote(result)}`);
      const shown = result.text.replace(/\s+/g, " ");
      console.log(`    ${only || problems.length ? shown : shown.slice(0, 240)}`);
      if (result.sources.length) console.log(`    sources: ${result.sources.join(", ")}`);
      for (const p of problems) console.log(`    PROBLEM: ${p}`);

      if (problems.length) failures.push(`${label}: ${problems.join("; ")}${backupNote(result)}`);
      else passed++;
      await sleep(PAUSE_MS);
    }
  }

  const run = total - notRun.length;
  const percent = run ? ` (${Math.round((passed / run) * 100)}%)` : "";
  console.log(`\nScore: ${passed}/${run} passed${percent}, of the ${run} questions that ran.`);
  console.log(`Passed ${passed}, failed ${failures.length}, not run ${notRun.length} (total ${total}).`);
  if (failures.length) console.log(`\nFailed:`);
  for (const f of failures) console.log(`  ✗ ${f}`);
  if (flagged.length) console.log(`\nNumbers not found in the sources (number check, log-only, not scored):`);
  for (const f of flagged) console.log(`  ? ${f}`);
  if (notRun.length) console.log(`\nNot run (Gemini unavailable, not scored):`);
  for (const n of notRun) console.log(`  – ${n}`);
  process.exitCode = failures.length ? 1 : notRun.length ? 2 : 0;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
