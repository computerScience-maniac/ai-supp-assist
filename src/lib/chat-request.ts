import type { ChatMessage } from "@/lib/ai";

/**
 * Turns the browser's request into a safe, bounded conversation.
 *
 * Only the latest question is strictly validated. Older messages are trimmed
 * and shortened instead of rejected, so a long conversation never gets stuck.
 */

export const MAX_QUESTION_CHARS = 1000;
/** How many recent messages are kept as context. */
export const MAX_HISTORY_MESSAGES = 8;
/** Earlier answers can be long; only their start is needed as context. */
const MAX_HISTORY_CHARS = 1500;

/**
 * Every earlier question of the conversation, oldest first, so questions about
 * the chat itself ("what was my first question?") can be answered even when the
 * messages above have been trimmed. Questions are short, so this stays small.
 */
const MAX_EARLIER_QUESTIONS = 50;
const MAX_EARLIER_QUESTION_CHARS = 300;

export type ParsedChatRequest = { messages: ChatMessage[]; earlierQuestions: string[] } | { error: string };

export function parseChatRequest(body: unknown): ParsedChatRequest {
  const input = (body as { messages?: unknown } | null)?.messages;
  if (!Array.isArray(input) || input.length === 0) return { error: "Please type a question." };

  const last = input[input.length - 1];
  const question = typeof last?.content === "string" ? last.content.trim() : "";
  if (last?.role !== "user" || !question) return { error: "Please type a question." };
  if (question.length > MAX_QUESTION_CHARS) {
    return { error: `Please keep your question under ${MAX_QUESTION_CHARS} characters.` };
  }

  // Keep the most recent valid messages before the question, shortened.
  const history: ChatMessage[] = input
    .slice(0, -1)
    .filter(
      (m): m is ChatMessage =>
        (m?.role === "user" || m?.role === "assistant") &&
        typeof m.content === "string" &&
        m.content.trim() !== "",
    )
    .slice(-(MAX_HISTORY_MESSAGES - 1))
    .map((m) => ({ role: m.role, content: m.content.trim().slice(0, MAX_HISTORY_CHARS) }));

  // The conversation sent to the model must start with a customer message.
  while (history.length && history[0].role !== "user") history.shift();

  const earlierInput = (body as { earlierQuestions?: unknown }).earlierQuestions;
  const earlierQuestions = Array.isArray(earlierInput)
    ? earlierInput
        .filter((q): q is string => typeof q === "string" && q.trim() !== "")
        .slice(-MAX_EARLIER_QUESTIONS)
        .map((q) => q.trim().slice(0, MAX_EARLIER_QUESTION_CHARS))
    : [];

  return { messages: [...history, { role: "user", content: question }], earlierQuestions };
}
