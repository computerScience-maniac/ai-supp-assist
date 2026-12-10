/**
 * Retry and fallback helpers shared by AI providers. Nothing vendor-specific here.
 */

/** HTTP statuses that mean "busy or briefly broken, try again soon". */
const TRANSIENT_STATUSES = new Set([429, 500, 502, 503, 504]);

/** Thrown when every model and every retry failed with temporary errors. */
export class AIUnavailableError extends Error {
  constructor(cause: unknown) {
    // Keep the last error's text (e.g. "429" / "503") so logs and scripts can still see it.
    super(`All AI models are busy or unavailable. Last error: ${errorText(cause)}`, { cause });
    this.name = "AIUnavailableError";
  }
}

/** True for overloads, rate limits and network blips: errors worth retrying. */
export function isTransientError(err: unknown): boolean {
  if (err instanceof AIUnavailableError) return false; // already retried everything
  const status = (err as { status?: unknown } | null)?.status;
  if (typeof status === "number") return TRANSIENT_STATUSES.has(status);
  return /\b(429|500|502|503|504)\b|UNAVAILABLE|RESOURCE_EXHAUSTED|fetch failed|ECONNRESET|ETIMEDOUT/i.test(
    errorText(err),
  );
}

/** True when the AI service is overloaded or rate limited, after all retries. */
export function isAIBusyError(err: unknown): boolean {
  return err instanceof AIUnavailableError || isTransientError(err);
}

/** Exponential backoff with jitter: about 0.5s, 1s, 2s... capped at 4s. */
export function backoffDelay(retry: number): number {
  const base = Math.min(500 * 2 ** retry, 4000);
  return base / 2 + Math.random() * (base / 2);
}

export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Remembers which models failed recently, so the next call (or a restarted
 * stream) tries a healthy model first instead of hitting the busy one again.
 */
const COOLDOWN_MS = 60_000;
const coolingUntil = new Map<string, number>();

function markFailed(model: string) {
  coolingUntil.set(model, Date.now() + COOLDOWN_MS);
}

/** Healthy models in their configured order, then cooling ones (soonest ready first). */
function orderByHealth(models: readonly string[]): string[] {
  const now = Date.now();
  const ready = models.filter((m) => (coolingUntil.get(m) ?? 0) <= now);
  const cooling = models
    .filter((m) => !ready.includes(m))
    .sort((a, b) => coolingUntil.get(a)! - coolingUntil.get(b)!);
  return [...ready, ...cooling];
}

/** An attempt that got no response in time. Overloaded models sometimes take 30s+ to fail. */
class AttemptTimeoutError extends Error {
  readonly status = 504;
  constructor(model: string, ms: number) {
    super(`${model} did not respond within ${ms}ms`);
    this.name = "AttemptTimeoutError";
  }
}

/** Don't start an attempt with less time than this left: it couldn't succeed. */
const MIN_ATTEMPT_MS = 2_000;

export type FallbackOptions = {
  /** Tries on the preferred model before moving on. Fallback models get one try each. */
  attemptsPerModel?: number;
  /** Max wait for one attempt. For a stream, the wait for its first piece. */
  attemptTimeoutMs?: number;
  /** Stop trying once this much time has passed in total. */
  budgetMs?: number;
};

/**
 * Runs `call` with the first model; on a temporary error (or no response in
 * time) retries it after a short backoff, then tries each other model once.
 * A model that doesn't exist (404) is skipped. Other errors are thrown at once.
 * Throws AIUnavailableError if every attempt failed with temporary errors.
 *
 * `call` must pass `signal` to the request so a slow attempt can be cancelled.
 */
export async function withFallback<T>(
  task: string,
  models: readonly string[],
  call: (model: string, signal: AbortSignal) => Promise<T>,
  { attemptsPerModel = 2, attemptTimeoutMs = 8_000, budgetMs = 20_000 }: FallbackOptions = {},
): Promise<T> {
  const deadline = Date.now() + budgetMs;
  let lastError: unknown;
  let busy = false;

  const ordered = orderByHealth(models);
  models: for (const model of ordered) {
    const attempts = model === ordered[0] ? attemptsPerModel : 1;
    for (let attempt = 1; attempt <= attempts; attempt++) {
      // Wait before retrying the same model; switching to another model needs no wait.
      if (attempt > 1) await sleep(backoffDelay(attempt - 2));
      const timeLeft = deadline - Date.now();
      if (timeLeft < MIN_ATTEMPT_MS) break models;

      const timeout = Math.min(attemptTimeoutMs, timeLeft);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeout);
      try {
        const result = await call(model, controller.signal);
        coolingUntil.delete(model);
        return result;
      } catch (caught) {
        const err = controller.signal.aborted ? new AttemptTimeoutError(model, timeout) : caught;
        lastError = err;
        if ((err as { status?: unknown }).status === 404) {
          // Model retired or not available to this account: don't retry it.
          console.warn(`[ai] ${task}: skipping ${model}, not available: ${shortError(err)}`);
          coolingUntil.set(model, Date.now() + 60 * COOLDOWN_MS);
          continue models;
        }
        if (!isTransientError(err)) throw err;
        busy = true;
        const wait = requestedWaitMs(err);
        if (wait > COOLDOWN_MS) {
          // e.g. a daily free-tier quota is used up: retrying this model now is pointless.
          console.warn(`[ai] ${task}: ${model} is out of quota for ${Math.round(wait / 60_000)} min, skipping it`);
          coolingUntil.set(model, Date.now() + Math.min(wait, 6 * 60 * COOLDOWN_MS));
          continue models;
        }
        console.warn(`[ai] ${task} on ${model} failed (attempt ${attempt}/${attempts}): ${shortError(err)}`);
      } finally {
        clearTimeout(timer); // a stream that started keeps going without a time limit
      }
    }
    markFailed(model);
  }
  throw busy || !lastError ? new AIUnavailableError(lastError) : lastError;
}

/** Call when a model fails after it started answering (e.g. mid-stream). */
export function reportModelFailure(model: string, err: unknown) {
  if (!isTransientError(err)) return;
  markFailed(model);
  console.warn(`[ai] ${model} failed mid-stream: ${shortError(err)}`);
}

/** How long the API asked us to wait before retrying (Google's RetryInfo), or 0. */
function requestedWaitMs(err: unknown): number {
  const seconds = errorText(err).match(/retryDelay\\?":\s*\\?"(\d+(?:\.\d+)?)s/)?.[1];
  return seconds ? Number(seconds) * 1000 : 0;
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function shortError(err: unknown): string {
  const status = (err as { status?: unknown } | null)?.status;
  const text = errorText(err).replace(/\s+/g, " ");
  return `${typeof status === "number" ? `${status} ` : ""}${text.slice(0, 160)}`;
}
