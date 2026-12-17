import assert from "node:assert/strict";
import { test } from "node:test";
import { CalculationError, describeCalculation, evaluate, formatFraction, runCalculations } from "./calculator";

const show = (expression: string) => formatFraction(evaluate(expression).value).text;

test("decimal arithmetic is exact, with no floating-point errors", () => {
  assert.equal(show("0.1 + 0.2"), "0.30");
  assert.equal(show("(16.99 - 3.99) * 12"), "156.00");
  assert.equal(show("16.99 * 12 - 163.08"), "40.80");
  assert.equal(show("86.28 * 2"), "172.56");
  assert.equal(show("(3.99 + 2.00) * 12"), "71.88");
  assert.equal(show("1.1 * 1.1"), "1.21");
});

test("operator precedence, parentheses and unary minus", () => {
  assert.equal(show("2 + 3 * 4"), "14.00");
  assert.equal(show("(2 + 3) * 4"), "20.00");
  assert.equal(show("10 - 4 - 3"), "3.00");
  assert.equal(show("100 / 10 / 2"), "5.00");
  assert.equal(show("-3.99 + 8.99"), "5.00");
  assert.equal(show("-(2 + 3)"), "-5.00");
});

test("percentages: postfix % and percent differences, rounded half away from zero", () => {
  assert.equal(show("16.99 * 20%"), "3.40");
  const percent = formatFraction(evaluate("(16.99 - 8.99) / 8.99 * 100").value);
  assert.deepEqual(percent, { text: "88.99", rounded: true });
  assert.equal(show("0.125"), "0.13");
  assert.equal(show("-0.125"), "-0.13");
  assert.equal(show("0.124"), "0.12");
});

test("$ signs, × ÷ and thousands separators are accepted", () => {
  assert.equal(show("$16.99 × 12"), "203.88");
  assert.equal(show("1,000 ÷ 8"), "125.00");
});

test("invalid expressions are rejected", () => {
  for (const bad of ["", "2 +", "(2 + 3", "2 3", "process.exit()", "2 ** 3", "x * 12", "1 / 0", "1 / (2 - 2)"]) {
    assert.throws(() => evaluate(bad), CalculationError, bad);
  }
  assert.throws(() => evaluate("1+".repeat(150) + "1"));
});

const PASSAGES = "Starter — $3.99 per month. Pro — $16.99 per month. Yearly total $163.08. Saves 20%.";

test("calculations using numbers from the documents are kept", () => {
  const [calc] = runCalculations([{ label: "Pro minus Starter per year", expression: "(16.99 - 3.99) * 12" }], PASSAGES);
  assert.equal(calc.result, "156.00");
  assert.equal(calc.rounded, false);
  assert.equal(describeCalculation(calc), "Pro minus Starter per year: (16.99 − 3.99) × 12 = 156.00");
});

test("numbers written differently still match the documents (3.99 vs 3.990, 20 vs 20%)", () => {
  assert.equal(runCalculations([{ label: "x", expression: "3.990 + 20%" }], PASSAGES).length, 1);
});

test("calculations with numbers not in the documents are dropped", () => {
  const calcs = runCalculations(
    [
      { label: "invented price", expression: "(14.99 - 3.99) * 12" },
      { label: "fine", expression: "16.99 * 12" },
      { label: "broken", expression: "16.99 *" },
    ],
    PASSAGES,
  );
  assert.deepEqual(calcs.map((c) => c.label), ["fine"]);
});

test("small constants (months, years, percent) are allowed; numbers from the question too", () => {
  assert.equal(runCalculations([{ label: "2 years", expression: "163.08 * 2" }], PASSAGES).length, 1);
  assert.equal(runCalculations([{ label: "18 months", expression: "3.99 * 18" }], PASSAGES).length, 0);
  assert.equal(runCalculations([{ label: "18 months", expression: "3.99 * 18" }], PASSAGES + " for 18 months?").length, 1);
});

test("whole-number calculations stay whole", () => {
  const [calc] = runCalculations([{ label: "websites", expression: "10 * 2" }], "Up to 10 websites");
  assert.equal(calc.result, "20");
});

test("amounts written with cents keep cents, even when the result is whole", () => {
  const [calc] = runCalculations([{ label: "add-on per year", expression: "2.00 * 12" }], "$2.00 per month");
  assert.equal(calc.result, "24.00");
});
