import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_HISTORY_MESSAGES, parseChatRequest } from "./chat-request";

const longConversation = Array.from({ length: 30 }, (_, i) => ({
  role: i % 2 === 0 ? "user" : "assistant",
  content: i % 2 === 0 ? `Question ${i}?` : "A very long answer. ".repeat(200), // ~4,000 characters
}));

test("a long conversation with long answers is trimmed, not rejected", () => {
  const result = parseChatRequest({ messages: [...longConversation, { role: "user", content: "Last question?" }] });
  assert.ok("messages" in result);
  assert.ok(result.messages.length <= MAX_HISTORY_MESSAGES);
  assert.equal(result.messages[0].role, "user"); // context always starts with the customer
  assert.equal(result.messages.at(-1)?.content, "Last question?");
  assert.ok(result.messages.every((m) => m.content.length <= 1500));
});

test("broken history entries are skipped, not fatal", () => {
  const result = parseChatRequest({
    messages: [{ role: "system", content: "x" }, { role: "assistant" }, null, { role: "user", content: "Hi?" }],
  });
  assert.deepEqual(result, { messages: [{ role: "user", content: "Hi?" }] });
});

test("empty or whitespace-only questions are rejected", () => {
  assert.ok("error" in parseChatRequest({ messages: [{ role: "user", content: "   " }] }));
  assert.ok("error" in parseChatRequest({ messages: [] }));
  assert.ok("error" in parseChatRequest(null));
});

test("over-long questions get a clear message", () => {
  const result = parseChatRequest({ messages: [{ role: "user", content: "x".repeat(1001) }] });
  assert.deepEqual(result, { error: "Please keep your question under 1000 characters." });
});
