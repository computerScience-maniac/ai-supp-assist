import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canonicalValue,
  checkNumbers,
  describeUnverified,
  findNumbers,
  numberCheckAction,
  regenerationNote,
  runNumberCheck,
  toAsciiDigits,
  type NumberCheck,
} from "./number-check";

// Fake passages, written like the sample documents.
const PRICING = `### Business — $8.99 per month
- Up to 10 websites
- 50 GB SSD storage
- Daily backups, kept for 14 days
### Pro — $16.99 per month
- Unlimited websites
- 200 GB NVMe storage
| Pro | $16.99 | $13.59 | $163.08 |
- .com domain registration: $12.99 per year
- Dedicated IP address (Starter and Business plans): $3.00 per month
Northwind Hosting offers three shared hosting plans. Paying yearly saves 20% compared to monthly billing.`;

const SUPPORT = `Our support team is available 24/7 through live chat, with a 15-minute average response time.
We guarantee 99.9% uptime every month. Email: support@northwind-hosting.example.
Point your domain to ns1.northwind-hosting.example and ns2.northwind-hosting.example.
Last updated: November 1, 2026. You may send up to 1,000 emails per day.`;

const SOURCES = [PRICING, SUPPORT];

/** The unverified numbers of `answer`, as written. */
const unverified = (answer: string, sources = SOURCES) => checkNumbers(answer, sources).unverified.map((n) => n.text);

test("values are compared, not text: currency signs, trailing zeros and separators", () => {
  assert.deepEqual(unverified("The domain costs $12.99 per year."), []);
  assert.deepEqual(unverified("The domain costs 12.99 dollars per year."), []);
  assert.deepEqual(unverified("The domain costs USD 12.99 per year."), []);
  assert.deepEqual(unverified("The dedicated IP is $3 per month."), []); // $3.00 in the passage
  assert.deepEqual(unverified("You can send up to 1000 emails a day."), []); // 1,000 in the passage
  assert.equal(canonicalValue("156.00"), "156");
  assert.equal(canonicalValue("0156.50"), "156.5");
  assert.equal(canonicalValue("1,000.50"), "1000.5");
});

test("a number that appears nowhere in the sources is reported, with its context", () => {
  const check = checkNumbers("Pro costs **$8.00** more per month than Business.", SOURCES);
  assert.equal(check.checked, 1);
  assert.equal(check.unverified.length, 1);
  assert.equal(check.unverified[0].text, "$8.00");
  assert.equal(check.unverified[0].value, "8");
  assert.match(check.unverified[0].context, /Pro costs \*\*\$8\.00\*\* more per month/);
});

test("units and attached words: 30-day, 15-minute, 99.9%, 24/7, 50GB, 1st", () => {
  assert.deepEqual(unverified("Backups are kept for 14 days, with a 15-minute response time."), []);
  assert.deepEqual(unverified("We guarantee 99.9% uptime and save you 20%."), []);
  assert.deepEqual(unverified("Support is available 24/7."), []);
  assert.deepEqual(unverified("Business has 50GB of storage; Pro has 200 GB."), []);
  assert.deepEqual(unverified("It was updated on November 1st, 2026."), []);
  // The unit doesn't hide a wrong number.
  assert.deepEqual(unverified("Backups are kept for a 30-day period."), ["30"]);
  assert.deepEqual(unverified("Pro has 500GB of storage."), ["500"]);
});

test("numbers the customer wrote are accepted: '2 years', 'after 45 days'", () => {
  const customer = "What's the total for 2 years of Business? I cancelled after 45 days.";
  assert.deepEqual(unverified("For 2 years, and since it's been 45 days...", [...SOURCES, customer]), []);
  assert.deepEqual(unverified("For 2 years, and since it's been 45 days..."), ["2", "45"]);
});

test("calculated results are accepted, with their inputs, as describeCalculation writes them", () => {
  const calc = "Pro minus Business, per month, monthly billing ($): 16.99 − 8.99 = 8.00";
  assert.deepEqual(unverified("Pro costs $8.00 more per month (16.99 − 8.99 = 8.00).", [...SOURCES, calc]), []);
});

test("citation markers are not numbers", () => {
  assert.deepEqual(unverified("Business costs $8.99 per month [1][3]. Pro costs $16.99 [12]."), []);
  assert.deepEqual(unverified("Both include a staging environment [1, 2]."), []);
  assert.equal(checkNumbers("Business costs $8.99 per month [7].", SOURCES).checked, 1);
});

test("list numbers at the start of a line are not numbers, but numbers inside the item are", () => {
  const answer = "1. Business: $8.99 per month\n2. Pro: $16.99 per month\n  3) Starter: $4.49 per month";
  assert.deepEqual(unverified(answer), ["$4.49"]);
  // A price at the start of a line is still a price.
  assert.deepEqual(unverified("12.99 is the yearly price of a .com domain."), []);
  assert.deepEqual(unverified("13.99 is the yearly price of a .com domain."), ["13.99"]);
});

test("email addresses, web addresses and host names are not numbers", () => {
  assert.deepEqual(unverified("Write to support@northwind-hosting.example or billing2@northwind-hosting.example."), []);
  assert.deepEqual(unverified("Set your nameservers to ns1.northwind-hosting.example and ns2.northwind-hosting.example."), []);
  assert.deepEqual(unverified("See https://status.northwind-hosting.example/incidents/2026/7 for updates."), []);
  assert.deepEqual(unverified("Use mail3.example.com."), []);
});

test("Arabic and Persian digits are read as numbers", () => {
  assert.equal(toAsciiDigits("٨٫٩٩"), "8.99");
  assert.equal(toAsciiDigits("۱۲٫۹۹"), "12.99");
  assert.deepEqual(unverified("خطة Business تكلف ٨٫٩٩ دولار شهريًا"), []);
  assert.deepEqual(unverified("خطة Pro تكلف ١٧ دولار شهريًا"), ["17"]);
  assert.deepEqual(unverified("Darija: l-plan Business b ٨٫٩٩ $ f chhar"), []);
});

test("a decimal comma (8,99) is read as a decimal, a thousands comma (1,000) as thousands", () => {
  assert.deepEqual(unverified("Le plan Business coûte 8,99 $ par mois."), []);
  assert.deepEqual(unverified("Le plan Pro coûte 17,50 $ par mois."), ["17,50"]);
  assert.deepEqual(unverified("Up to 1,000 emails per day."), []);
  assert.deepEqual(findNumbers("1,000 and 12,99").map((n) => n.value), ["1000", "12.99"]);
});

test("number words in the sources count, so digits for them are accepted; words in answers aren't checked", () => {
  assert.deepEqual(unverified("We offer 3 shared hosting plans."), []); // "three" in the passage
  assert.deepEqual(unverified("We offer three plans and five add-ons."), []); // words are not checked
  assert.deepEqual(unverified("We offer 5 add-ons."), ["5"]);
});

test("dates, times and version numbers from the sources are accepted", () => {
  assert.deepEqual(unverified("The pricing page was last updated on November 1, 2026."), []);
  assert.deepEqual(unverified("Prices were last updated in 2025."), ["2025"]);
  const php = "We support PHP versions 8.1 to 8.4. Maintenance starts at 06:00 UTC.";
  assert.deepEqual(unverified("PHP 8.1 to 8.4 are supported; maintenance is at 06:00.", [php]), []);
  assert.deepEqual(unverified("PHP 8.5 is supported.", [php]), ["8.5"]);
});

test("numbers inside words are not numbers; an answer with no numbers checks nothing", () => {
  assert.deepEqual(findNumbers("Use ns1 for x2 and mp3 files."), []);
  assert.deepEqual(checkNumbers("No, we do not offer phone support.", SOURCES), { unverified: [], checked: 0 });
});

test("a realistic answer: only the number the model worked out itself is reported", () => {
  const answer = `The Pro plan costs **$16.99 per month**, which is **$8.00** more than Business at **$8.99** [1][2].
- **Websites:** Business includes up to 10 websites; Pro includes unlimited websites [1].
- **Dedicated IP:** Pro includes one; Business can add it for $3.00 per month [3].
Contact support@northwind-hosting.example for help, available 24/7 [4].`;
  assert.deepEqual(unverified(answer), ["$8.00"]);
});

test("the production log line has the count and the numbers, never the words around them", () => {
  const check = checkNumbers("My domain is shop-paris.example and Pro costs $8.00 more for my 6 sites.", SOURCES);
  assert.equal(
    describeUnverified(check),
    "[number-check] 2 of 2 numbers not found in the sources: $8.00, 6 (attempt 1: writing the answer again)",
  );
  assert.match(describeUnverified(check, 2)!, /\(attempt 2: sending the support fallback\)$/);
  assert.doesNotMatch(describeUnverified(check)!, /shop|domain|costs|sites/);
  assert.equal(describeUnverified(checkNumbers("Business costs $8.99.", SOURCES)), null);
});

test("an error in the check or in its report never escapes, and the call stays synchronous", (t) => {
  const errors: string[] = [];
  t.mock.method(console, "error", (message: string) => errors.push(message));

  const brokenCheck = (): NumberCheck => {
    throw new Error("regex exploded");
  };
  let reported = false;
  const result = runNumberCheck("Pro costs $8.00 more.", SOURCES, () => (reported = true), brokenCheck);
  assert.equal(result, null); // not a promise: nothing to wait for; null means "send the answer as it is"
  assert.equal(reported, false);

  // A broken report still returns the check, so blocking keeps working.
  let fromBrokenReport: NumberCheck | null = null;
  assert.doesNotThrow(() => {
    fromBrokenReport = runNumberCheck("Pro costs $8.00 more.", SOURCES, () => {
      throw new TypeError("logger down");
    });
  });
  assert.deepEqual(fromBrokenReport!.unverified.map((n) => n.text), ["$8.00"]);

  assert.deepEqual(errors, [
    "[number-check] the check failed and was skipped: regex exploded",
    "[number-check] reporting the check failed: logger down",
  ]);
});

test("a working check is handed to the report", () => {
  let got: NumberCheck | undefined;
  runNumberCheck("Pro costs $8.00 more.", SOURCES, (check) => (got = check));
  assert.deepEqual(got?.unverified.map((n) => n.text), ["$8.00"]);
});

test("an answer is sent, written again once, then replaced by the support fallback", () => {
  const clean = checkNumbers("Business costs $8.99 per month [1].", SOURCES);
  const flagged = checkNumbers("Pro costs $8.00 more than Business.", SOURCES);
  assert.equal(numberCheckAction(clean, 1), "send");
  assert.equal(numberCheckAction(clean, 2), "send");
  assert.equal(numberCheckAction(flagged, 1), "regenerate");
  assert.equal(numberCheckAction(flagged, 2), "fallback");
  // A check that failed to run never holds an answer back.
  assert.equal(numberCheckAction(null, 1), "send");
  assert.equal(numberCheckAction(null, 2), "send");
});

test("the regeneration note names the numbers once each, never the answer's words", () => {
  const flagged = checkNumbers("For my shop, Pro costs $8.00 more; that's $8.00 a month, or 96 a year.", SOURCES);
  const note = regenerationNote(flagged);
  assert.match(note, /: \$8\.00, 96\. /);
  assert.doesNotMatch(note, /shop|costs/);
});
