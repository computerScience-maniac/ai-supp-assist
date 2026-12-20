import type { Metadata } from "next";
import Link from "next/link";
import { AskButton, ChatWidget } from "@/components/landing/chat-widget";
import { COMPANY, LANDING_EXAMPLE_QUESTIONS, planQuestion } from "@/lib/company";

/*
 * The landing page of the fictional demo company. Every fact on it comes from
 * the documents in content/northwind/, so the page and the assistant always agree.
 */

export const metadata: Metadata = {
  title: `${COMPANY.name} · Web hosting that just works`,
  description: `Demo site of a fictional hosting company, with an AI support assistant that answers from ${COMPANY.name}'s own documents.`,
};

const PLANS = [
  {
    name: "Starter",
    monthly: "3.99",
    yearly: "3.19",
    audience: "For a personal site, a portfolio or a small blog.",
    features: ["1 website", "10 GB SSD storage", "5 email accounts", "Free SSL certificate", "Daily backups, kept 7 days"],
  },
  {
    name: "Business",
    monthly: "8.99",
    yearly: "7.19",
    audience: "For small businesses and online shops.",
    popular: true,
    features: [
      "Up to 10 websites",
      "50 GB SSD storage",
      "50 email accounts",
      "Free domain for the first year*",
      "Staging environment",
      "Daily backups, kept 14 days",
    ],
  },
  {
    name: "Pro",
    monthly: "16.99",
    yearly: "13.59",
    audience: "For agencies and high-traffic sites.",
    features: [
      "Unlimited websites",
      "200 GB NVMe storage",
      "Unlimited email accounts",
      "Free domain for the first year*",
      "Priority support and a dedicated IP",
      "Daily backups, kept 30 days",
    ],
  },
];

const FACTS = [
  { value: "99.9%", label: "uptime guarantee" },
  { value: "30 days", label: "money-back guarantee" },
  { value: "3", label: "data centers in the EU and US" },
  { value: "24/7", label: "live chat and email support" },
];

const FEATURES = [
  { title: "Free SSL on every site", text: "Certificates from Let's Encrypt, installed and renewed automatically." },
  { title: "Daily backups", text: "Restore your files or database from the dashboard in a few clicks." },
  { title: "One-click WordPress", text: "Install WordPress in seconds. Security updates are applied for you." },
  { title: "Email on your domain", text: "Mailboxes with 5 GB each. Use webmail or any app over IMAP and SMTP." },
  { title: "Free migration", text: "Our team moves your first site from your old host for free." },
  { title: "No renewal surprises", text: "You renew at the price you signed up with. No introductory prices." },
];

const primaryButton =
  "rounded-xl bg-zinc-900 px-5 py-3 font-medium text-white hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900";
const secondaryButton =
  "rounded-xl border border-zinc-300 bg-white px-5 py-3 font-medium text-zinc-900 hover:border-zinc-900";

export default function Home() {
  return (
    <div className="flex flex-1 flex-col bg-white text-zinc-900">
      <p className="bg-sky-50 px-4 py-2 text-center text-sm text-sky-900">
        {COMPANY.name} is a fictional company. This site demos an AI support assistant that answers only from the
        company&apos;s documents, with sources.
      </p>

      <header className="mx-auto flex w-full max-w-6xl items-center gap-6 px-4 py-5 sm:px-6">
        <Link href="/" className="flex items-center gap-2 text-lg font-semibold tracking-tight">
          <Logo />
          {COMPANY.name}
        </Link>
        <nav className="ml-auto hidden gap-6 text-sm text-zinc-600 sm:flex">
          <a href="#plans" className="hover:text-zinc-900">Plans</a>
          <a href="#features" className="hover:text-zinc-900">Features</a>
          <a href="#support" className="hover:text-zinc-900">Support</a>
        </nav>
        <AskButton className="ml-auto rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-medium hover:border-zinc-900 sm:ml-0">
          Support chat
        </AskButton>
      </header>

      <main>
        {/* Hero */}
        <section className="mx-auto grid max-w-6xl gap-12 px-4 pt-10 pb-16 sm:px-6 lg:grid-cols-[1.2fr_1fr] lg:items-center lg:pt-16">
          <div>
            <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
              Web hosting that just works.
            </h1>
            <p className="mt-5 max-w-xl text-lg text-zinc-600">
              Fast hosting for personal sites, small businesses and agencies. Free SSL, daily backups and 24/7
              support on every plan, from <strong className="text-zinc-900">$3.99 a month</strong>.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="#plans" className={primaryButton}>See plans</a>
              <AskButton className={secondaryButton}>Ask our assistant</AskButton>
            </div>
          </div>

          <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-6">
            <p className="font-semibold">Have a question? Just ask.</p>
            <p className="mt-1 text-sm text-zinc-600">
              Our assistant answers instantly from our policies and guides, and shows where each answer comes from.
            </p>
            <ul className="mt-4 space-y-2">
              {LANDING_EXAMPLE_QUESTIONS.map((q) => (
                <li key={q}>
                  <AskButton
                    question={q}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-4 py-3 text-left text-sm hover:border-zinc-900"
                  >
                    {q}
                    <span aria-hidden className="text-zinc-400">→</span>
                  </AskButton>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Key facts */}
        <section aria-label="Key facts" className="border-y border-zinc-200 bg-zinc-50">
          <dl className="mx-auto grid max-w-6xl grid-cols-2 gap-6 px-4 py-8 sm:px-6 md:grid-cols-4">
            {FACTS.map((f) => (
              <div key={f.label} className="flex flex-col">
                <dt className="text-sm text-zinc-600">{f.label}</dt>
                <dd className="order-first text-2xl font-semibold tracking-tight">{f.value}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Plans */}
        <section id="plans" className="mx-auto max-w-6xl scroll-mt-6 px-4 py-20 sm:px-6">
          <h2 className="text-3xl font-semibold tracking-tight">Simple plans, honest prices</h2>
          <p className="mt-3 text-zinc-600">
            Pay monthly, or save 20% with yearly billing. Every plan includes free SSL, daily backups, a one-click
            WordPress installer and 24/7 support.
          </p>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {PLANS.map((plan) => (
              <article
                key={plan.name}
                className={`flex flex-col rounded-2xl border p-6 ${plan.popular ? "border-zinc-900 shadow-lg" : "border-zinc-200"}`}
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-semibold">{plan.name}</h3>
                  {plan.popular && (
                    <span className="rounded-full bg-zinc-900 px-2.5 py-0.5 text-xs font-medium text-white">
                      Most popular
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm text-zinc-600">{plan.audience}</p>
                <p className="mt-5">
                  <span className="text-4xl font-semibold tracking-tight">${plan.monthly}</span>
                  <span className="text-zinc-600"> / month</span>
                </p>
                <p className="mt-1 text-sm text-zinc-600">or ${plan.yearly} / month billed yearly</p>
                <ul className="mt-6 flex-1 space-y-2 text-sm">
                  {plan.features.map((f) => (
                    <li key={f} className="flex gap-2">
                      <CheckIcon />
                      {f}
                    </li>
                  ))}
                </ul>
                <AskButton
                  question={planQuestion(plan.name)}
                  className={`mt-8 ${plan.popular ? primaryButton : secondaryButton}`}
                >
                  Ask about {plan.name}
                </AskButton>
              </article>
            ))}
          </div>
          <p className="mt-6 text-sm text-zinc-500">
            * With yearly billing. Prices in US dollars, excluding sales tax or VAT. You renew at the same price.
          </p>
        </section>

        {/* Features */}
        <section id="features" className="scroll-mt-6 bg-zinc-50 py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2 className="text-3xl font-semibold tracking-tight">Everything your site needs</h2>
            <div className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((f) => (
                <div key={f.title}>
                  <h3 className="font-semibold">{f.title}</h3>
                  <p className="mt-1.5 text-zinc-600">{f.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Support */}
        <section id="support" className="mx-auto max-w-6xl scroll-mt-6 px-4 py-20 sm:px-6">
          <div className="rounded-3xl bg-zinc-900 px-6 py-12 text-white sm:px-12">
            <h2 className="text-3xl font-semibold tracking-tight">Answers in seconds, day or night</h2>
            <p className="mt-3 max-w-2xl text-zinc-300">
              Our AI assistant answers from our own policies and guides, and shows the passage behind every answer.
              If it can&apos;t find something, it says so and points you to our team at {COMPANY.supportEmail}.
            </p>
            <AskButton className="mt-8 rounded-xl bg-white px-5 py-3 font-medium text-zinc-900 hover:bg-zinc-200">
              Start a conversation
            </AskButton>
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-200">
        {/*
          Left-aligned with room below, so the floating chat button never covers the link.
          A plain <a>, not <Link>: a normal page load between the landing page and the
          full-page chat keeps the browser's Back and Forward buttons simple and reliable.
        */}
        <div className="mx-auto max-w-6xl px-4 pt-8 pb-24 text-sm text-zinc-500 sm:px-6 sm:pb-8">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <span>© 2026 {COMPANY.name}, a fictional company for demo purposes.</span>
            <a href="/chat" className="underline-offset-4 hover:text-zinc-900 hover:underline">
              Full-page support chat
            </a>
          </div>
          <p className="mt-3 text-xs text-zinc-400">
            Demo built by Omar Mounsif ·{" "}
            <a
              href="https://omar-mounsif.vercel.app"
              target="_blank"
              rel="noopener noreferrer"
              className="underline-offset-4 hover:text-zinc-700 hover:underline"
            >
              Portfolio
            </a>{" "}
            ·{" "}
            <a
              href="https://github.com/computerScience-maniac/ai-supp-assist"
              target="_blank"
              rel="noopener noreferrer"
              className="underline-offset-4 hover:text-zinc-700 hover:underline"
            >
              Code
            </a>
          </p>
        </div>
      </footer>

      <ChatWidget />
    </div>
  );
}

function Logo() {
  return (
    <svg viewBox="0 0 32 32" className="size-8" aria-hidden>
      <rect width="32" height="32" rx="8" className="fill-zinc-900" />
      <path d="M9 22V10l14 12V10" fill="none" stroke="white" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 20 20" className="mt-0.5 size-4 shrink-0 text-emerald-600" fill="none" stroke="currentColor" strokeWidth={2.5} aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="m4 10.5 4 4 8-9" />
    </svg>
  );
}
