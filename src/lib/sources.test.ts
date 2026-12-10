import assert from "node:assert/strict";
import { test } from "node:test";
import { passageBody, sourceLabel, transcriptSourceLines } from "./sources";

const refund = (section: string, n: number) => ({
  number: n,
  documentName: "refund-policy.md",
  content: `# Northwind Hosting — Refund Policy\n## ${section}\n\nSome text.`,
});

test("a source is named by its document's title and section", () => {
  assert.equal(sourceLabel(refund("What is not refundable", 1)), "Refund policy: What is not refundable");
  assert.equal(
    sourceLabel({
      documentName: "faq.md",
      content: "# Northwind Hosting — Frequently Asked Questions\n## Websites\n### Do you support Windows?\n\nNo.",
    }),
    "Frequently asked questions: Do you support Windows?",
  );
  assert.equal(
    sourceLabel({ documentName: "x.md", content: "# Northwind Hosting — Terms of Service\n\nText." }),
    "Terms of service",
  );
});

test("a document without headings is named after its file", () => {
  assert.equal(sourceLabel({ documentName: "release-notes.txt", content: "Plain text." }), "Release notes");
});

test("a transcript lists each passage once, with every number that cites it", () => {
  const lines = transcriptSourceLines([
    refund("30-day money-back guarantee", 1),
    refund("What is not refundable", 2),
    refund("What is not refundable", 3),
  ]);
  assert.deepEqual(lines, [
    "[1] Refund policy: 30-day money-back guarantee",
    "[2][3] Refund policy: What is not refundable",
  ]);
});

test("a passage is shown without the headings its label already names", () => {
  assert.equal(passageBody("# Refund Policy\n## Abuse\n\nRefunds may be refused."), "Refunds may be refused.");
  assert.equal(passageBody("No headings here."), "No headings here.");
});
