import assert from "node:assert/strict";
import { test } from "node:test";
import { splitIntoChunks } from "./chunk";

test("Markdown: one chunk per section, with the headings above it as context", () => {
  const doc = "# FAQ\n\n## Websites\n\n### Do you support Windows?\n\nNo. All servers run Linux.\n\n### Is SSL included?\n\nYes, free.";
  assert.deepEqual(splitIntoChunks(doc), [
    "# FAQ\n## Websites\n### Do you support Windows?\n\nNo. All servers run Linux.",
    "# FAQ\n## Websites\n### Is SSL included?\n\nYes, free.",
  ]);
});

test("text without headings is split by paragraphs, within the size limit", () => {
  const paragraph = "This sentence is about hosting plans. ".repeat(10).trim(); // ~380 chars
  const chunks = splitIntoChunks(Array(6).fill(paragraph).join("\n\n"), { maxChars: 1000 });
  assert.ok(chunks.length >= 3);
  assert.ok(chunks.every((c) => c.length <= 1000));
});

test("a long section is split, and every part keeps its headings", () => {
  const doc = "# Terms\n\n## Billing\n\n" + Array(5).fill("Paragraph about billing rules. ".repeat(12).trim()).join("\n\n");
  const chunks = splitIntoChunks(doc, { maxChars: 800 });
  assert.ok(chunks.length > 1);
  assert.ok(chunks.every((c) => c.startsWith("# Terms\n## Billing\n\n")));
});
