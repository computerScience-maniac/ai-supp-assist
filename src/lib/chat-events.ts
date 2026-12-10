/**
 * The events streamed by /api/chat, shared by the server and the chat UI.
 */

export type ChatSource = {
  /** Matches the [n] marker in the answer text. */
  number: number;
  documentName: string;
  content: string;
};

export type ChatEvent =
  | { type: "text"; text: string }
  | { type: "sources"; sources: ChatSource[] }
  | { type: "error"; message: string };
