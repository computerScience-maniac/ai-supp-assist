import assert from "node:assert/strict";
import { test } from "node:test";
import { CANNED_REPLIES } from "./company";
import { detectSmallTalk } from "./small-talk";

const user = (content: string) => ({ role: "user" as const, content });
const assistant = (content: string) => ({ role: "assistant" as const, content });

test("common greetings, thanks and goodbyes are recognized, with punctuation and emoji", () => {
  assert.equal(detectSmallTalk([user("Hi!")]), "greeting");
  assert.equal(detectSmallTalk([user("Thanks!! 👍")]), "thanks");
  assert.equal(detectSmallTalk([user("bye")]), "goodbye");
  assert.equal(detectSmallTalk([user("Thanks, bye")]), "goodbye");
  assert.equal(detectSmallTalk([user("No thanks.")]), "goodbye");
  assert.equal(detectSmallTalk([user("That's all")]), "goodbye");
});

test('"no" ends the conversation only after "anything else?"', () => {
  assert.equal(detectSmallTalk([user("thanks"), assistant(CANNED_REPLIES.thanks), user("no")]), "goodbye");
  assert.equal(detectSmallTalk([user("Can I pay by PayPal?"), assistant("Yes [1]."), user("no")]), null);
  assert.equal(detectSmallTalk([user("no")]), null);
});

test("questions and anything unusual are left to the query planner", () => {
  assert.equal(detectSmallTalk([user("hi, can I get a refund?")]), null);
  assert.equal(detectSmallTalk([user("thanks, and for Pro?")]), null);
  assert.equal(detectSmallTalk([user("skjbvjh")]), null);
});
