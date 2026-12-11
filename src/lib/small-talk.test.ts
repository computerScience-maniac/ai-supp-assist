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

test('"I have another question" invites the question, even after goodbye', () => {
  const afterGoodbye = [user("bye"), assistant(CANNED_REPLIES.goodbye)];
  assert.equal(detectSmallTalk([...afterGoodbye, user("I have more")]), "more");
  assert.equal(detectSmallTalk([...afterGoodbye, user("wait, one more question!")]), "more");
  const afterClarifying = [user("what about money?"), assistant("Do you mean our plans and prices, billing, or website setup?")];
  assert.equal(detectSmallTalk([...afterClarifying, user("no I have another")]), "more");
  assert.equal(detectSmallTalk([...afterClarifying, user("I mean another question")]), "more");
  assert.equal(detectSmallTalk([user("I have another question.")]), "more");
  assert.equal(detectSmallTalk([user("oh wait, actually I still have one more")]), "more");
  assert.equal(detectSmallTalk([user("can I ask something else?")]), "more");
  assert.equal(detectSmallTalk([user("thanks"), assistant(CANNED_REPLIES.thanks), user("yes")]), "more");
});

test("a question that is actually asked is not mistaken for \"I have more\"", () => {
  assert.equal(detectSmallTalk([user("I have another question about refunds")]), null);
  assert.equal(detectSmallTalk([user("one more thing: can I pay by PayPal?")]), null);
  assert.equal(detectSmallTalk([user("yes in those area")]), null);
  assert.equal(detectSmallTalk([user("yes")]), null);
});
