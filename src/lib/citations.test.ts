import assert from "node:assert/strict";
import { test } from "node:test";
import { CitationRenumberer } from "./citations";

function run(pieces: string[], passageCount = 5) {
  const r = new CitationRenumberer(passageCount);
  const text = pieces.map((p) => r.push(p)).join("") + r.flush();
  return { text, cited: r.citedPassages() };
}

test("renumbers citations 1, 2, 3 in reading order", () => {
  const { text, cited } = run(["Refunds within 30 days [4]. No phone support [2]. Again [4]."]);
  assert.equal(text, "Refunds within 30 days [1]. No phone support [2]. Again [1].");
  assert.deepEqual(cited, [4, 2]); // display 1 = passage 4, display 2 = passage 2
});

test("handles a marker split across stream pieces", () => {
  const { text } = run(["Yes [", "3", "]. And [", "1][3]."]);
  assert.equal(text, "Yes [1]. And [2][1].");
});

test('expands "[1, 3]" and drops numbers that match no passage', () => {
  const { text, cited } = run(["A [5, 2]. B [9]."], 5);
  assert.equal(text, "A [1][2]. B .");
  assert.deepEqual(cited, [5, 2]);
});

test("keeps ordinary brackets that are not citations", () => {
  const { text, cited } = run(["Use the [Billing] page ["]);
  assert.equal(text, "Use the [Billing] page [");
  assert.deepEqual(cited, []);
});
