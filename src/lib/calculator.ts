/**
 * Exact arithmetic for answers that need a calculation.
 *
 * The AI never calculates. It only writes which calculation to do (for
 * example "(16.99 - 3.99) * 12"); this file computes it. Numbers are exact
 * fractions (BigInt), not floating point, so 0.1 + 0.2 is exactly 0.3 and
 * money amounts never pick up rounding errors. Results are rounded to cents
 * only when they are shown.
 *
 * Supported: numbers (1,000.50 style; a leading $ is ignored), + - * / × ÷,
 * parentheses, unary minus, and a postfix % (20% = 0.2).
 */

export class CalculationError extends Error {}

// BigInt() calls, not ZERO-style literals: the project's TypeScript target is ES2017.
const ZERO = BigInt(0);
const ONE = BigInt(1);
const TWO = BigInt(2);
const TEN = BigInt(10);
const HUNDRED = BigInt(100);

/** An exact fraction n/d, always reduced, with d > 0. */
export type Fraction = { n: bigint; d: bigint };

const abs = (x: bigint) => (x < ZERO ? -x : x);

function gcd(a: bigint, b: bigint): bigint {
  a = abs(a);
  b = abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

function fraction(n: bigint, d: bigint): Fraction {
  if (d === ZERO) throw new CalculationError("Division by zero.");
  if (d < ZERO) [n, d] = [-n, -d];
  const g = gcd(n, d) || ONE;
  return { n: n / g, d: d / g };
}

const add = (a: Fraction, b: Fraction) => fraction(a.n * b.d + b.n * a.d, a.d * b.d);
const subtract = (a: Fraction, b: Fraction) => fraction(a.n * b.d - b.n * a.d, a.d * b.d);
const multiply = (a: Fraction, b: Fraction) => fraction(a.n * b.n, a.d * b.d);
const divide = (a: Fraction, b: Fraction) => fraction(a.n * b.d, a.d * b.n);

/** "1,234.50" -> 1234.5 as an exact fraction. */
export function parseNumber(text: string): Fraction {
  const clean = text.replace(/,/g, "");
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(clean)) throw new CalculationError(`Not a number: "${text}".`);
  const [whole, decimals = ""] = clean.split(".");
  return fraction(BigInt((whole || "0") + decimals), TEN ** BigInt(decimals.length));
}

/** A key that is equal for equal numbers: "3", "3.0" and "3.00" give the same key. */
const key = (f: Fraction) => `${f.n}/${f.d}`;

/** Digits with optional thousands separators and decimals: 3.99, 1,000, 163.08, .5 */
const NUMBER = /\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?|\.\d+/g;

/** Every number written in a text (prices in passages, "2 years" in a question). */
export function numbersIn(text: string): Fraction[] {
  return [...text.matchAll(NUMBER)].map((m) => parseNumber(m[0]));
}

type Token = { type: "number"; value: Fraction; text: string } | { type: "op"; value: string };

const MAX_EXPRESSION_LENGTH = 200;

function tokenize(expression: string): Token[] {
  if (expression.length > MAX_EXPRESSION_LENGTH) throw new CalculationError("Expression is too long.");
  const tokens: Token[] = [];
  let i = 0;
  while (i < expression.length) {
    const ch = expression[i];
    if (/\s|\$/.test(ch)) {
      i++;
    } else if ("+-*/()%×÷".includes(ch)) {
      tokens.push({ type: "op", value: ch === "×" ? "*" : ch === "÷" ? "/" : ch });
      i++;
    } else if (/[\d.]/.test(ch)) {
      const sticky = new RegExp(NUMBER.source, "y");
      sticky.lastIndex = i;
      const m = sticky.exec(expression);
      if (!m) throw new CalculationError(`Unexpected "${ch}".`);
      tokens.push({ type: "number", value: parseNumber(m[0]), text: m[0] });
      i += m[0].length;
    } else {
      throw new CalculationError(`Unexpected "${ch}".`);
    }
  }
  if (tokens.length === 0) throw new CalculationError("Empty expression.");
  return tokens;
}

export type Evaluation = {
  value: Fraction;
  /** Every number written in the expression, in order. */
  literals: Fraction[];
  /** Some number was written with decimals ("2.00"): show the result in cents too. */
  hasDecimals: boolean;
};

/** Evaluates an expression exactly. Throws CalculationError if it is not valid. */
export function evaluate(expression: string): Evaluation {
  const tokens = tokenize(expression);
  const literals: Fraction[] = [];
  let pos = 0;

  const peek = () => tokens[pos];
  const isOp = (value: string) => peek()?.type === "op" && peek().value === value;

  // expr := term (("+" | "-") term)*
  function expr(): Fraction {
    let value = term();
    while (isOp("+") || isOp("-")) {
      const op = tokens[pos++].value;
      const right = term();
      value = op === "+" ? add(value, right) : subtract(value, right);
    }
    return value;
  }

  // term := unary (("*" | "/") unary)*
  function term(): Fraction {
    let value = unary();
    while (isOp("*") || isOp("/")) {
      const op = tokens[pos++].value;
      const right = unary();
      value = op === "*" ? multiply(value, right) : divide(value, right);
    }
    return value;
  }

  // unary := ("-" | "+") unary | postfix
  function unary(): Fraction {
    if (isOp("-")) {
      pos++;
      const value = unary();
      return fraction(-value.n, value.d);
    }
    if (isOp("+")) {
      pos++;
      return unary();
    }
    return postfix();
  }

  // postfix := primary "%"*
  function postfix(): Fraction {
    let value = primary();
    while (isOp("%")) {
      pos++;
      value = divide(value, fraction(HUNDRED, ONE));
    }
    return value;
  }

  // primary := number | "(" expr ")"
  function primary(): Fraction {
    const token = tokens[pos++];
    if (!token) throw new CalculationError("Expression ends too early.");
    if (token.type === "number") {
      literals.push(token.value);
      return token.value;
    }
    if (token.value === "(") {
      const value = expr();
      if (!isOp(")")) throw new CalculationError('Missing ")".');
      pos++;
      return value;
    }
    throw new CalculationError(`Unexpected "${token.value}".`);
  }

  const value = expr();
  const hasDecimals = tokens.some((t) => t.type === "number" && t.text.includes("."));
  if (pos < tokens.length) throw new CalculationError(`Unexpected "${tokens[pos].type === "op" ? tokens[pos].value : "number"}".`);
  return { value, literals, hasDecimals };
}

/**
 * The value rounded half away from zero to two decimals, e.g. "156.00" or
 * "88.99". Whole numbers stay whole when `wholeIfExact` is set ("24", not "24.00").
 */
export function formatFraction(value: Fraction, wholeIfExact = false): { text: string; rounded: boolean } {
  if (wholeIfExact && value.d === ONE) return { text: value.n.toString(), rounded: false };
  const scaled = value.n * HUNDRED;
  let cents = scaled / value.d; // truncates toward zero
  const remainder = abs(scaled % value.d);
  if (remainder * TWO >= value.d) cents += value.n < ZERO ? -ONE : ONE;
  const sign = cents < ZERO ? "-" : "";
  const digits = abs(cents).toString().padStart(3, "0");
  return {
    text: `${sign}${digits.slice(0, -2)}.${digits.slice(-2)}`,
    rounded: remainder !== ZERO,
  };
}

/**
 * Small whole numbers the AI may use without them appearing in the documents:
 * months in a year, a few years, percent. Anything else must be copied from
 * the passages or the customer's messages.
 */
const ALLOWED_CONSTANTS = new Set(
  [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 24, 36, 52, 100, 365].map((n) => key(fraction(BigInt(n), ONE))),
);

export type CalculationRequest = { label: string; expression: string };

export type Calculation = CalculationRequest & {
  /** The result, rounded to cents for display, e.g. "156.00". */
  result: string;
  /** True if rounding changed the exact value (e.g. 88.9877... shown as 88.99). */
  rounded: boolean;
};

/**
 * Computes the requested calculations. A request is dropped (and logged) if
 * its expression is invalid or uses a number that appears neither in
 * `sourceText` (the passages and the customer's messages) nor in the small
 * allowed constants: that number would have been made up.
 */
export function runCalculations(requests: CalculationRequest[], sourceText: string): Calculation[] {
  const known = new Set(numbersIn(sourceText).map(key));
  const results: Calculation[] = [];

  for (const request of requests) {
    try {
      const { value, literals, hasDecimals } = evaluate(request.expression);
      const unknown = literals.filter((l) => !known.has(key(l)) && !ALLOWED_CONSTANTS.has(key(l)));
      if (unknown.length) {
        throw new CalculationError(`uses numbers not in the documents: ${unknown.map((u) => formatFraction(u, true).text).join(", ")}`);
      }
      const wholeIfExact = !hasDecimals && !request.expression.includes("%");
      const { text, rounded } = formatFraction(value, wholeIfExact);
      results.push({ ...request, result: text, rounded });
    } catch (err) {
      if (!(err instanceof CalculationError)) throw err;
      console.warn(`Calculation dropped ("${request.expression}"): ${err.message}`);
    }
  }
  return results;
}

/** One line for the answer prompt: "Pro minus Starter per year: (16.99 − 3.99) × 12 = 156.00". */
export function describeCalculation(c: Calculation): string {
  const expression = c.expression.replace(/\*/g, "×").replace(/(?<=\s)-(?=\s)/g, "−").replace(/\s+/g, " ").trim();
  return `${c.label}: ${expression} = ${c.result}${c.rounded ? " (rounded to 2 decimals)" : ""}`;
}
