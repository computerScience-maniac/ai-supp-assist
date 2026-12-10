import { answer } from "@/lib/chat";
import type { ChatEvent } from "@/lib/chat-events";
import { parseChatRequest } from "@/lib/chat-request";

export const maxDuration = 30;

/**
 * Streams an answer as newline-delimited JSON events:
 *   {"type":"text","text":"..."}      pieces of the answer, as they are written
 *   {"type":"sources","sources":[...]} the passages the answer cited, at the end
 *   {"type":"error","message":"..."}   if something went wrong mid-answer
 */
export async function POST(request: Request) {
  const parsed = parseChatRequest(await request.json().catch(() => null));
  if ("error" in parsed) {
    return Response.json({ error: parsed.error }, { status: 400 });
  }

  let events: AsyncIterable<ChatEvent>;
  try {
    ({ events } = await answer(parsed.messages));
  } catch (err) {
    console.error("Chat failed before streaming:", err);
    return Response.json({ error: friendlyError(err) }, { status: 502 });
  }

  const encoder = new TextEncoder();
  const responseStream = new ReadableStream({
    async start(controller) {
      const send = (event: ChatEvent) => controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      try {
        for await (const event of events) send(event);
      } catch (err) {
        console.error("Chat failed while streaming:", err);
        send({ type: "error", message: friendlyError(err) });
      }
      controller.close();
    },
  });

  return new Response(responseStream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}

function friendlyError(err: unknown): string {
  if (String(err).includes("429")) {
    return "The assistant is getting a lot of questions right now. Please try again in a minute.";
  }
  return "Sorry, something went wrong. Please try again.";
}
