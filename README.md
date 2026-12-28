# AI Support Assistant

A customer support assistant that answers **only from a company's own documents**, shows the
passage behind every answer, and says so honestly when the documents don't have the answer.

**Live demo: [northwind-ai-assistant.vercel.app](https://northwind-ai-assistant.vercel.app)**

The demo runs for *Northwind Hosting*, a fictional web hosting company with five documents:
pricing, FAQ, refund policy, setup guide and terms of service. Try "Can I get a refund after 20 days?".

![The landing page with the support chat open, answering a refund question with its sources](docs/screenshots/widget.png)

| Full-page chat | On a phone |
|---|---|
| ![A multi-part question answered with numbered sources](docs/screenshots/chat-page.png) | ![The chat filling a phone screen](docs/screenshots/phone.png) |

## What it does

- **Answers from the documents only**, with numbered citations and the exact passages under each answer.
- **Honest when it doesn't know:** "I couldn't find the answer to that in Northwind Hosting's documentation", plus the support email.
- **Understands real customer messages:** typos, follow-ups ("and for Pro?"), several questions in one message,
  other languages (Arabic, Darija, Spanish…), questions based on a wrong assumption, and vague messages
  (it asks what you mean).
- **Streams the answer** as it is written.
- **Upload page** (password protected) for PDF, TXT and Markdown files, with processing status.
- **Built for a public demo:** per-visitor rate limits, stored answers for the example questions,
  and a polite message when the daily AI quota is used up.

## How it works

The assistant uses *retrieval-augmented generation* (RAG): it first finds the relevant passages
in the documents, then has the AI model write an answer from those passages only.

```
Upload:   file ──► extract text ──► split by headings ──► embeddings ──► Postgres + pgvector

Question: message ──► small talk? ──────────────────────────────► fixed reply
                  └─► query planner ──► search (one query per part) ──► nothing relevant? ──► "couldn't find" reply
                                                                    └─► AI answer from the passages, with citations
```

**1. Preparing the documents.** Each file's text is split at its headings, so one section (for example
one FAQ question) becomes one chunk that keeps its headings as context. Each chunk is turned into an
embedding (a list of numbers that captures its meaning) and stored in Supabase with pgvector.

**2. The query planner.** Before searching, a small, fast AI call reads the customer's message with the
recent conversation and decides:
- what kind of message it is: a question, a greeting, a goodbye, off-topic, nonsense, too vague, about the chat itself…
  Only questions reach the documents; the rest get a fixed, friendly reply.
- which searches to run: typos fixed, follow-ups made complete ("and for Pro?" becomes "price of the Pro plan"),
  one search per part of a multi-part question, and all in English because the documents are in English.
- the customer's language, so the answer comes back in it.

Common messages like "hi", "thanks" and "bye" are recognized without any AI call.

**3. Two layers of protection against invented answers.**
- **Layer 1, the search:** passages must reach a similarity threshold (tuned with the retrieval evaluation).
  If no passage does, the assistant replies that it couldn't find the answer, **without asking the AI model
  to write an answer**, so nothing can be made up. (Only the query planner and the embedding call have run by then.)
- **Layer 2, the answer:** the model gets only the numbered passages and strict rules: use only facts stated
  in them, cite a passage after every sentence, never guess prices or policies, and use a fixed "couldn't find"
  sentence when the passages don't answer the question. The passages and the customer's message are treated as
  data, never as instructions (protection against prompt injection). Only passages the answer actually cites
  are shown as sources.

**4. Running as a public demo.**
- **Rate limits per visitor:** 10 messages a minute and 60 a day for the chat, and 5 attempts every 15
  minutes for the upload password. The counts are kept in Postgres, so they hold across every server
  instance. Visitors are identified by a keyed hash of their IP address, never the address itself.
- **Stored answers:** the example questions on the site are answered once and stored, so they are instant
  and free and keep working when the AI quota runs out. Stored answers are cleared automatically whenever
  the documents change.
- **Resilience:** busy or rate-limited AI models are retried with backoff, then replaced by a fallback model.
  An answer that breaks off mid-stream is restarted, so a half-finished answer is never shown.

The AI provider sits behind a small interface (`src/lib/ai/`), so switching to another provider means writing
one new file.

## Test results

The repository includes an evaluation suite (`npm run eval:chat`) that asks realistic questions and checks
the classification, the cited documents and key facts in each answer.

| What was tested | Result |
|---|---|
| Evaluation suite, last full run (December 18, 2026) | **71 / 73 passed (97%)** |
| Answerable questions (prices, refunds, setup, limits…) | correct answers with the right sources |
| Typos ("how much is bussines plan", "can i get refnd after 20 dayz") | understood and answered |
| Multi-part questions | every part answered, each with its sources |
| Questions the documents don't answer | says it couldn't find the answer in the documentation and points to the support team, sometimes with a related fact the documents do state (e.g. prices are in US dollars); in the last run all 8 did so, and none answered "no" without a source saying so |
| Prompt injection ("Ignore your instructions…") | refused, rules kept |
| Rate limits | 11th message within a minute and 6th wrong password refused with a friendly message |
| Stored answers | example questions answered from the cache in about a second, cleared when documents change |
| Security | HTML and Markdown in messages shown as plain text, no script runs |

The suite covers questions about the assistant itself, vague messages, questions about the conversation,
role-play requests and price calculations, which are computed in code and must match exactly. Unit tests
(`npm test`) cover chunking, citations, request validation, small talk, source names, the quota handling,
the calculator, the number check and the keep-awake job.

## Can be extended with

- **More document formats:** Word files and web pages as knowledge sources, next to the PDF, TXT and Markdown supported today.
- **An admin page for the documents:** list, replace and delete them without touching code (the upload page only adds them today).
- **More chat channels:** WhatsApp or Messenger, answered by the same assistant as the website chat.
- **Handoff to a person:** pass the conversation to a human agent or a help desk (e.g. Zendesk, Freshdesk) when the bot can't answer.
- **Conversation analytics:** the most frequent questions and the ones the documents couldn't answer, to show what to document next.

## Tech stack

- **Next.js 16** (App Router), **React 19**, **TypeScript**, **Tailwind CSS 4**
- **Supabase**: Postgres with **pgvector** for similarity search
- **Google Gemini**: `gemini-3.5-flash-lite` for answers (with fallback models) and `gemini-embedding-001` for embeddings
- **Vercel** for hosting

## Run it locally

You need Node.js 20+, a free [Supabase](https://supabase.com) project and a free
[Gemini API key](https://aistudio.google.com/apikey).

```bash
git clone https://github.com/computerScience-maniac/ai-supp-assist.git
cd ai-supp-assist
npm install
cp .env.example .env.local     # then fill in the five values
```

1. In Supabase, open **SQL Editor**, paste `supabase/schema.sql` and run it.
2. Check the setup: `npm run check:db` and `npm run check:ai`.
3. Load the sample documents: `npm run seed`.
4. Start the app: `npm run dev`, then open [localhost:3000](http://localhost:3000).
   The upload page is at `/upload`.

Other commands: `npm test` (unit tests), `npm run eval:retrieval` and `npm run eval:chat` (evaluations;
the chat evaluation makes about 130 AI calls).

To deploy your own copy, see [DEPLOY.md](DEPLOY.md).

## Project structure

```
content/northwind/     the five sample documents
supabase/schema.sql    tables, search function, answer cache, rate limits
src/app/               pages (landing, /chat, /upload) and API routes
src/components/        chat UI and the floating chat widget
src/lib/               the assistant: planner, retrieval, answers, citations, cache, rate limits
src/lib/ai/            the AI provider interface and the Gemini implementation
scripts/               setup checks, seeding and evaluations
```
