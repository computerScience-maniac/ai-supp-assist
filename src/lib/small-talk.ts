import type { ChatMessage } from "@/lib/ai/types";
import { CANNED_REPLIES } from "@/lib/company";

/**
 * Recognizes the most common small talk ("hi", "thanks", "bye", "no thanks")
 * without an AI call. These get the same fixed reply every time, cost no API
 * quota, and can't be misread by the model. Anything else goes to the query
 * planner, which handles the long tail (other languages, typos, mixed messages).
 */

export type SmallTalkKind = "greeting" | "thanks" | "goodbye" | "assistant" | "more";

const PHRASES: Record<Exclude<SmallTalkKind, "more">, string[]> = {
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

/**
 * "I have another question", "no I have more", "I mean another question", ...:
 * the customer has more to ask but hasn't asked it yet. Anchored at both ends,
 * so "I have another question about refunds" is left to the planner.
 */
const MORE = new RegExp(
  [
    // Optional lead-in: "no", "yes", "wait", "I mean", ...
    /^(?:(?:no|nope|yes|yeah|yep|yup|oh|um|hmm|wait|actually|well|but|and|ok|okay|sorry|hold on|i mean|not yet) )*/,
    // Optional "I have" / "can I ask" / "there's" ...
    /(?:(?:i|i ve|ive|i still|i do|i actually) (?:have|got|ve got|need to ask|want to ask) |(?:can|could|may) i ask |i (?:would|d) like to ask |theres |there is |just )?/,
    /(?:(?:a|an|one|some|a few|few) )?/,
    /(?:more|another|other|another one|one more|second|something else|question|questions)/,
    /(?: (?:question|questions|one|thing|things|please))*$/,
  ]
    .map((part) => part.source)
    .join(""),
);

/** A plain "no" only means "I'm done" right after we asked whether there's anything else. */
const NO = ["no", "nope", "nah", "non", "la"];
/** A plain "yes" after "anything else?" means they have another question. */
const YES = ["yes", "yeah", "yep", "yup", "sure", "yes please", "oui", "si", "iyeh", "wah"];

/** Our replies that end by asking whether the customer needs anything else. */
const ASKS_ANYTHING_ELSE: string[] = [CANNED_REPLIES.thanks];

export function detectSmallTalk(messages: ChatMessage[]): SmallTalkKind | null {
  const latest = normalize(messages[messages.length - 1]?.content ?? "");
  if (!latest) return null;

  for (const kind of Object.keys(PHRASES) as (keyof typeof PHRASES)[]) {
    if (PHRASES[kind].includes(latest)) return kind;
  }
  if (MORE.test(latest)) return "more";

  const previous = messages[messages.length - 2];
  const askedAnythingElse = previous?.role === "assistant" && ASKS_ANYTHING_ELSE.includes(previous.content.trim());
  if (askedAnythingElse && NO.includes(latest)) return "goodbye";
  if (askedAnythingElse && YES.includes(latest)) return "more";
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
