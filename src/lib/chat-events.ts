/**
 * The events streamed by /api/chat, shared by the server and the chat UI.
 */

export type ChatSource = {
  /** Matches the [n] marker in the answer text. */
  number: number;
  documentName: string;
  content: string;
};

/** Shown when the AI service stays overloaded or rate limited after all retries. */
export const BUSY_MESSAGE = "The assistant is very busy right now, please try again in a minute.";

/** Shown when the demo's daily AI quota is used up. Example questions still work: their answers are stored. */
export const QUOTA_MESSAGE =
  "This free demo has used up today's AI quota, so I can't answer new questions until it resets at midnight " +
  "Pacific time. The example questions on the page still work. Thanks for your patience!";

export type ChatEvent =
  | { type: "text"; text: string }
  | { type: "sources"; sources: ChatSource[] }
  /** The answer is being restarted after an error: discard the text received so far. */
  | { type: "reset" }
  | { type: "error"; message: string };
