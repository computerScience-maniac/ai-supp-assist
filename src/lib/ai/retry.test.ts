import assert from "node:assert/strict";
import { test } from "node:test";
import { AIQuotaError, AIUnavailableError, isAIQuotaError, parseJSONWithRetry, withFallback } from "./retry";

/** Shaped like Gemini's error when a free-tier daily quota is used up. */
function dailyQuotaError() {
  return Object.assign(
    new Error('{"error":{"code":429,"status":"RESOURCE_EXHAUSTED","quotaId":"GenerateRequestsPerDayPerProjectPerModel-FreeTier"}}'),
    { status: 429 },
  );
}

test("when every model is out of daily quota, a quota error is thrown and the models are not called again", async () => {
  const calls: string[] = [];
  const outOfQuota = async (model: string) => {
    calls.push(model);
    throw dailyQuotaError();
  };

  await assert.rejects(withFallback("test", ["quota-a", "quota-b"], outOfQuota), AIQuotaError);
  assert.deepEqual(calls, ["quota-a", "quota-b"]); // one try each: retrying a daily quota is pointless

  await assert.rejects(withFallback("test", ["quota-a", "quota-b"], outOfQuota), (err) => isAIQuotaError(err));
  assert.equal(calls.length, 2); // known to be out of quota until the reset: no new calls
});

test("a model out of quota is skipped in favour of one that still works", async () => {
  const result = await withFallback("test", ["quota-c", "working"], async (model) => {
    if (model === "quota-c") throw dailyQuotaError();
    return `answer from ${model}`;
  });
  assert.equal(result, "answer from working");
});

test("busy models (not out of quota) give the ordinary 'busy' error", async () => {
  const busy = async () => {
    throw Object.assign(new Error("503 UNAVAILABLE"), { status: 503 });
  };
  await assert.rejects(withFallback("test", ["busy-a"], busy, { attemptsPerModel: 1 }), (err) => {
    return err instanceof AIUnavailableError && !isAIQuotaError(err);
  });
});

/** A fake AI call that returns these replies in order, counting the calls. */
function replies(...texts: string[]) {
  const call = async () => texts[call.count++];
  call.count = 0;
  return call;
}

test("a valid JSON reply is parsed without asking again", async () => {
  const call = replies('{"calculations": []}');
  assert.deepEqual(await parseJSONWithRetry("test", call), { calculations: [] });
  assert.equal(call.count, 1);
});

test("a reply that isn't valid JSON is asked for once more", async () => {
  const call = replies('{"calculations": [{"label": "x" "expression": "1"}]}', '{"calculations": []}');
  assert.deepEqual(await parseJSONWithRetry("test", call), { calculations: [] });
  assert.equal(call.count, 2);
});

test("two invalid JSON replies throw a SyntaxError, with no third try", async () => {
  const call = replies("not json", "{still not");
  await assert.rejects(parseJSONWithRetry("test", call), SyntaxError);
  assert.equal(call.count, 2);
});

test("an AI error is not retried here (withFallback already did)", async () => {
  let count = 0;
  const busy = async (): Promise<string> => {
    count++;
    throw new AIUnavailableError(new Error("503"));
  };
  await assert.rejects(parseJSONWithRetry("test", busy), AIUnavailableError);
  assert.equal(count, 1);
});
