import { isAIBusyError, isAIQuotaError } from "@/lib/ai";
import { answer } from "@/lib/chat";
import { BUSY_MESSAGE, QUOTA_MESSAGE, type ChatEvent } from "@/lib/chat-events";
import { parseChatRequest } from "@/lib/chat-request";
import { CHAT_LIMITS, checkRateLimit, rateLimitMessage, visitorId } from "@/lib/rate-limit";

// Leaves room for retries and model fallbacks when the AI service is busy.
export const maxDuration = 60;

/**
 * Streams an answer as newline-delimited JSON events:
 *   {"type":"text","text":"..."}      pieces of the answer, as they are written
 *   {"type":"reset"}                   the answer broke off and is restarting: discard the text so far
 *   {"type":"sources","sources":[...]} the passages the answer cited, at the end
 *   {"type":"error","message":"..."}   if something went wrong mid-answer
 */
export async function POST(request: Request) {
  const parsed = parseChatRequest(await request.json().catch(() => null));
  if ("error" in parsed) {
    return Response.json({ error: parsed.error }, { status: 400 });
  }

  const limit = await checkRateLimit(visitorId(request.headers), CHAT_LIMITS);
  if (!limit.ok) {
    return Response.json(
      { error: rateLimitMessage(limit) },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  let events: AsyncIterable<ChatEvent>;
  try {
    ({ events } = await answer(parsed.messages, { useCache: true, earlierQuestions: parsed.earlierQuestions }));
  } catch (err) {
    console.error("Chat failed before streaming:", err);
    return Response.json({ error: friendlyError(err) }, { status: isAIBusyError(err) ? 503 : 502 });
  }

  // Each read by the browser pulls the next event. If the visitor leaves (closes the
  // tab, refreshes, starts a new conversation), `cancel` stops the answer, so the
  // model stops writing and nothing is sent to a closed connection.
  const encoder = new TextEncoder();
  const encode = (event: ChatEvent) => encoder.encode(JSON.stringify(event) + "\n");
  const iterator = events[Symbol.asyncIterator]();
  const responseStream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { value, done } = await iterator.next();
        if (done) controller.close();
        else controller.enqueue(encode(value));
      } catch (err) {
        console.error("Chat failed while streaming:", err);
        controller.enqueue(encode({ type: "error", message: friendlyError(err) }));
        controller.close();
      }
    },
    async cancel() {
      await iterator.return?.();
    },
  });

  return new Response(responseStream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}

function friendlyError(err: unknown): string {
  if (isAIQuotaError(err)) return QUOTA_MESSAGE;
  return isAIBusyError(err) ? BUSY_MESSAGE : "Sorry, something went wrong. Please try again.";
}
