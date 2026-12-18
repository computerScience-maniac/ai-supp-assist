/**
 * Checks that every number in an answer can be traced to the text the answer
 * was written from: the passages, the calculated results and the customer's
 * own messages. A number found nowhere there was most likely worked out (or
 * invented) by the model, e.g. "$8.00 more" from $16.99 and $8.99.
 *
 * Numbers are compared by value, not as text: "$12.99", "12.99" and "USD 12.99"
 * are the same, "$156" equals "156.00", "1,000" equals "1000". Number words
 * ("three plans") in an answer are not checked; in the sources they count as
 * their value, so "3 plans" is accepted when a passage says "three plans".
 *
 * An answer that fails the check is written again once, told which numbers
 * were not found; if it fails again, the customer gets SUPPORT_FALLBACK
 * instead (see numberCheckAction). The chat calls the check through
 * runNumberCheck, so an error in it can never break an answer.
 */

export type FoundNumber = {
  /** The number as written in the answer, e.g. "$12.99" or "30". */
  text: string;
  /** Canonical value: no separators, no leading or trailing zeros ("156.00" -> "156"). */
  value: string;
  /** Position in the text that was checked. */
  index: number;
};

/** Eastern Arabic (٠-٩) and Persian (۰-۹) digits and separators, to ASCII. */
export function toAsciiDigits(text: string): string {
  return text
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/٫/g, ".") // Arabic decimal separator
    .replace(/٬/g, ","); // Arabic thousands separator
}

/** "0156.50" -> "156.5", "1,000" -> "1000", "12,99" (decimal comma) -> "12.99". */
export function canonicalValue(raw: string): string {
  let digits = raw;
  if (/^\d+,\d{1,2}$/.test(digits)) digits = digits.replace(",", "."); // decimal comma, e.g. French "8,99"
  digits = digits.replace(/,/g, "");
  let [whole, fraction = ""] = digits.split(".");
  whole = whole.replace(/^0+(?=\d)/, "");
  fraction = fraction.replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole;
}

/**
 * Text that contains digits but no claims to check: citation markers ("[2]",
 * "[1][3]", "[1, 2]"), list numbering at the start of a line ("1. ", "2) "),
 * email addresses, web addresses and host names ("ns1.northwind-hosting.example").
 * Replaced with spaces so the positions of the other numbers don't move.
 */
const IGNORED = [
  /\[\d+(?:\s*,\s*\d+)*\]/g,
  /^[ \t]*\d+[.)](?=[ \t])/gm,
  /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g,
  /\bhttps?:\/\/\S+/gi,
  /\b(?:[a-z0-9-]+\.)+[a-z][a-z0-9-]*\b/gi, // the last label starts with a letter, so "12.99" is not a host
];

function blankIgnored(text: string): string {
  let result = text;
  for (const pattern of IGNORED) result = result.replace(pattern, (m) => " ".repeat(m.length));
  return result;
}

/**
 * A number: "1,000", "1,000.50", "12.99", "12,99" (decimal comma) or "30".
 * Not inside a word or another number: "ns1" and "x2" are not numbers. A sign
 * or unit around it is not part of it: "$12.99", "30-day", "99.9%", "50GB", "1st".
 */
const NUMBER = /(?<![\w.,])(?:\d{1,3}(?:,\d{3})+(?:\.\d+)?(?!\d)|\d+,\d{1,2}(?![\d,])|\d+(?:\.\d+)?)/g;

/** Every number in `text`, after ignoring citation markers, list numbers, emails and hosts. */
export function findNumbers(text: string): FoundNumber[] {
  const ascii = blankIgnored(toAsciiDigits(text));
  const found: FoundNumber[] = [];
  for (const match of ascii.matchAll(NUMBER)) {
    const raw = match[0];
    // Keep a currency sign written right before it, so the report shows "$12.99".
    const before = ascii.slice(Math.max(0, match.index - 1), match.index);
    const text = /[$€£]/.test(before) ? before + raw : raw;
    found.push({ text, value: canonicalValue(raw), index: match.index });
  }
  return found;
}

const NUMBER_WORDS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70,
  eighty: 80, ninety: 90, hundred: 100, thousand: 1000, first: 1, second: 2, third: 3, once: 1, twice: 2,
};

/** The values a checked answer may use: every number written in the sources, in digits or as a word. */
export function allowedValues(sources: string[]): Set<string> {
  const allowed = new Set<string>();
  for (const source of sources) {
    for (const n of findNumbers(source)) allowed.add(n.value);
    for (const word of source.toLowerCase().match(/[a-z]+/g) ?? []) {
      if (word in NUMBER_WORDS) allowed.add(canonicalValue(String(NUMBER_WORDS[word])));
    }
  }
  return allowed;
}

export type NumberCheck = {
  /** Numbers in the answer that appear in none of the sources. */
  unverified: (FoundNumber & { context: string })[];
  /** How many numbers were checked in all. */
  checked: number;
};

/**
 * Checks every number in `answer` against `sources` (passages, calculated
 * results, the customer's messages). Each unverified number comes with a short
 * piece of the answer around it, for the logs.
 */
export function checkNumbers(answer: string, sources: string[]): NumberCheck {
  const allowed = allowedValues(sources);
  const numbers = findNumbers(answer);
  const unverified = numbers
    .filter((n) => !allowed.has(n.value))
    .map((n) => ({
      ...n,
      context: answer
        .slice(Math.max(0, n.index - 30), n.index + n.text.length + 30)
        .replace(/\s+/g, " ")
        .trim(),
    }));
  return { unverified, checked: numbers.length };
}

/**
 * Runs the check and hands the result to `report`, catching any error from
 * either: a bug in the check must never break or hold up an answer. Returns
 * the check, or null if the check itself failed (the answer is then sent as
 * it is). Synchronous.
 */
export function runNumberCheck(
  answer: string,
  sources: string[],
  report: (check: NumberCheck) => void,
  check: (answer: string, sources: string[]) => NumberCheck = checkNumbers,
): NumberCheck | null {
  let result: NumberCheck;
  try {
    result = check(answer, sources);
  } catch (err) {
    // Only the error: no answer text in the logs.
    console.error(`[number-check] the check failed and was skipped: ${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
  try {
    report(result);
  } catch (err) {
    console.error(`[number-check] reporting the check failed: ${err instanceof Error ? err.message : String(err)}`);
  }
  return result;
}

/** How many times an answer is written in all: the first try and one regeneration. */
export const MAX_ANSWER_ATTEMPTS = 2;

/**
 * What to do with an answer after its number check (attempt counts from 1):
 * send it, write it again, or send the support fallback instead. A check that
 * failed to run (null) never holds an answer back.
 */
export function numberCheckAction(check: NumberCheck | null, attempt: number): "send" | "regenerate" | "fallback" {
  if (!check || check.unverified.length === 0) return "send";
  return attempt < MAX_ANSWER_ATTEMPTS ? "regenerate" : "fallback";
}

/**
 * Added to the system prompt when an answer is written again: which numbers
 * were not found (the numbers only, never the answer's words).
 */
export function regenerationNote({ unverified }: NumberCheck): string {
  const numbers = [...new Set(unverified.map((n) => n.text))].join(", ");
  return (
    `\nImportant: a first draft of this answer used numbers that are written neither in the passages nor under "Calculated results": ${numbers}. ` +
    `Write the answer again using only numbers written there. Where a total, difference or saving is not listed, give the amounts it would come from instead of working it out.\n`
  );
}

/**
 * The production log line: how many numbers were not found, and which. No
 * words of the answer around them, since an answer can repeat what the
 * customer wrote. (The evals show those words; they use their own report.)
 */
export function describeUnverified({ unverified, checked }: NumberCheck, attempt = 1): string | null {
  if (unverified.length === 0) return null;
  const action = numberCheckAction({ unverified, checked }, attempt) === "regenerate" ? "writing the answer again" : "sending the support fallback";
  return `[number-check] ${unverified.length} of ${checked} numbers not found in the sources: ${unverified.map((n) => n.text).join(", ")} (attempt ${attempt}: ${action})`;
}
