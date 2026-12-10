import type { ChatMessage } from "@/lib/ai/types";
import { CANNED_REPLIES } from "@/lib/company";

/**
 * Recognizes the most common small talk ("hi", "thanks", "bye", "no thanks")
 * without an AI call. These get the same fixed reply every time, cost no API
 * quota, and can't be misread by the model. Anything else goes to the query
 * planner, which handles the long tail (other languages, typos, mixed messages).
 */

export type SmallTalkKind = "greeting" | "thanks" | "goodbye" | "assistant";

const PHRASES: Record<SmallTalkKind, string[]> = {
  greeting: [
    "hi", "hello", "hey", "hiya", "good morning", "good afternoon", "good evening",
    "salam", "salut", "bonjour", "hola", "hallo",
  ],
  thanks: [
    "thanks", "thank you", "thx", "ty", "thanks a lot", "thank you so much", "many thanks",
    "great thanks", "ok thanks", "okay thanks", "perfect thanks", "merci", "gracias", "shukran",
  ],
  goodbye: [
    "bye", "bye bye", "goodbye", "good bye", "see you", "see ya", "cya", "later", "take care",
    "thanks bye", "thank you bye", "ok bye", "okay bye", "thats all", "that is all", "thats it",
    "nothing else", "no thanks", "no thank you", "nope thanks", "im good", "im done", "all good",
    "no thats all", "no thats it", "no im good", "no nothing else", "nothing thanks",
  ],
  assistant: [
    "are you there", "are you still there", "you there", "are you still with me", "are you with me",
    "are you available", "are you a bot", "are you a robot", "are you human", "are you a human",
    "are you real", "is anyone there", "anyone there",
  ],
};

/** A plain "no" only means "I'm done" right after we asked whether there's anything else. */
const NO = ["no", "nope", "nah", "non", "la"];

/** Our replies that end by asking whether the customer needs anything else. */
const ASKS_ANYTHING_ELSE: string[] = [CANNED_REPLIES.thanks];

export function detectSmallTalk(messages: ChatMessage[]): SmallTalkKind | null {
  const latest = normalize(messages[messages.length - 1]?.content ?? "");
  if (!latest) return null;

  for (const kind of Object.keys(PHRASES) as SmallTalkKind[]) {
    if (PHRASES[kind].includes(latest)) return kind;
  }

  const previous = messages[messages.length - 2];
  if (NO.includes(latest) && previous?.role === "assistant" && ASKS_ANYTHING_ELSE.includes(previous.content.trim())) {
    return "goodbye";
  }
  return null;
}

/** Lowercase, no punctuation or emoji, single spaces: "Thanks!! 👍" -> "thanks". */
function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}
