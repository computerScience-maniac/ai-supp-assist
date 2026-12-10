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

export type ChatEvent =
  | { type: "text"; text: string }
  | { type: "sources"; sources: ChatSource[] }
  /** The answer is being restarted after an error: discard the text received so far. */
  | { type: "reset" }
  | { type: "error"; message: string };
