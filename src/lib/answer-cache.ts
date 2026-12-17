import "server-only";
import type { ChatEvent, ChatSource } from "@/lib/chat-events";
import { CACHED_QUESTIONS } from "@/lib/company";
import { getSupabase } from "@/lib/supabase";

/**
 * Stored answers for the questions offered as buttons on the site.
 *
 * The first time one of these questions is answered, the answer and its sources
 * are saved in Supabase. Later visitors get the saved answer: instantly, with
 * no AI call, even when the daily AI quota is used up.
 *
 * Saved answers are deleted automatically when the documents change (a trigger
 * in supabase/schema.sql), and expire after MAX_AGE_DAYS, so prompt or model
 * improvements reach them too. Bump VERSION to drop them all at once.
 */

const VERSION = 3; // 2: shorter answers (at most two extra points); 3: arithmetic done in code
const MAX_AGE_DAYS = 7;

type CachedAnswer = { text: string; sources: ChatSource[] };

/** Lowercase, no punctuation, single spaces: "What's included...?" and "whats included..." match. */
function normalize(question: string): string {
  return question
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const CACHEABLE = new Set(CACHED_QUESTIONS.map(normalize));

/**
 * The cache key for a question, or null if its answer isn't stored. These
 * questions don't depend on the conversation before them, so the key is the
 * question alone.
 */
export function cacheKey(question: string): string | null {
  const normalized = normalize(question);
  return CACHEABLE.has(normalized) ? `v${VERSION}:${normalized}` : null;
}

/** The stored answer, or null. Errors are logged and treated as "not stored". */
export async function getCachedAnswer(key: string): Promise<CachedAnswer | null> {
  try {
    const since = new Date(Date.now() - MAX_AGE_DAYS * 24 * 60 * 60 * 1000).toISOString();
    const { data, error } = await getSupabase()
      .from("answer_cache")
      .select("events")
      .eq("question", key)
      .gte("created_at", since)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return (data?.events as CachedAnswer | undefined) ?? null;
  } catch (err) {
    console.error("Reading the answer cache failed:", err);
    return null;
  }
}

async function storeAnswer(key: string, answer: CachedAnswer) {
  try {
    const { error } = await getSupabase()
      .from("answer_cache")
      .upsert({ question: key, events: answer, created_at: new Date().toISOString() });
    if (error) throw new Error(error.message);
  } catch (err) {
    console.error("Saving to the answer cache failed:", err);
  }
}

/**
 * Passes the answer's events through, and saves the answer once it is complete.
 * Only real answers with sources are saved: never an error or "I couldn't find".
 */
export async function* saveWhenComplete(key: string, events: AsyncIterable<ChatEvent>): AsyncGenerator<ChatEvent> {
  let text = "";
  let sources: ChatSource[] = [];
  let failed = false;
  for await (const event of events) {
    if (event.type === "text") text += event.text;
    if (event.type === "reset") text = "";
    if (event.type === "sources") sources = event.sources;
    if (event.type === "error") failed = true;
    yield event;
  }
  if (!failed && text && sources.length > 0) await storeAnswer(key, { text, sources });
}

/** Replays a stored answer a few words at a time, so it still appears as it is "typed". */
export async function* replay(answer: CachedAnswer): AsyncGenerator<ChatEvent> {
  const pieces = answer.text.match(/\S+\s*/g) ?? [answer.text];
  for (let i = 0; i < pieces.length; i += 3) {
    yield { type: "text", text: pieces.slice(i, i + 3).join("") };
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
  yield { type: "sources", sources: answer.sources };
}
