import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { handleKeepAwake } from "./keep-awake";

const SECRET = "test-secret-value";

function counter() {
  const calls = { count: 0 };
  const ping = async () => {
    calls.count++;
  };
  return { calls, ping };
}

test("the cron request with the right secret runs the query", async () => {
  const { calls, ping } = counter();
  const res = await handleKeepAwake(`Bearer ${SECRET}`, SECRET, ping);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true });
  assert.equal(calls.count, 1);
  assert.equal(res.headers.get("cache-control"), "no-store");
});

test("requests without the right secret are refused and touch nothing", async () => {
  const { calls, ping } = counter();
  for (const auth of [null, "", SECRET, "Bearer wrong", `Bearer ${SECRET}x`, `bearer ${SECRET}`]) {
    const res = await handleKeepAwake(auth, SECRET, ping);
    assert.equal(res.status, 401, String(auth));
  }
  assert.equal(calls.count, 0);
});

test("without CRON_SECRET configured, every request is refused", async () => {
  const { calls, ping } = counter();
  for (const secret of [undefined, ""]) {
    assert.equal((await handleKeepAwake("Bearer ", secret, ping)).status, 500);
    assert.equal((await handleKeepAwake("Bearer undefined", secret, ping)).status, 500);
  }
  assert.equal(calls.count, 0);
});

test("a failing query is reported as an error", async () => {
  const res = await handleKeepAwake(`Bearer ${SECRET}`, SECRET, async () => {
    throw new Error("paused");
  });
  assert.equal(res.status, 502);
});

test("the keep-awake route never imports the AI provider", () => {
  const sources = [
    new URL("../app/api/keep-awake/route.ts", import.meta.url),
    new URL("./keep-awake.ts", import.meta.url),
    new URL("./supabase.ts", import.meta.url),
  ].map((url) => readFileSync(url, "utf8"));
  for (const source of sources) {
    assert.doesNotMatch(source, /@\/lib\/ai|@google\/genai|gemini/i);
  }
});

test("the cron job is scheduled once a day (Vercel Hobby plan limit)", () => {
  const config = JSON.parse(readFileSync(new URL("../../vercel.json", import.meta.url), "utf8"));
  const job = config.crons?.find((c: { path: string }) => c.path === "/api/keep-awake");
  assert.ok(job, "cron job for /api/keep-awake");
  const [minute, hour, ...rest] = job.schedule.split(" ");
  assert.match(minute, /^\d+$/);
  assert.match(hour, /^\d+$/);
  assert.deepEqual(rest, ["*", "*", "*"]);
});
