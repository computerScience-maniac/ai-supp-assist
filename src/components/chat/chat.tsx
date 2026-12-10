"use client";

import { useEffect, useRef, useState } from "react";
import type { ChatEvent, ChatSource } from "@/lib/chat-events";
import { MAX_HISTORY_MESSAGES, MAX_QUESTION_CHARS } from "@/lib/chat-request";
import { Markdown } from "./markdown";
import { SourceList } from "./source-list";

type Message = {
  role: "user" | "assistant";
  content: string;
  /** When the question was sent, or when the reply finished (ms since epoch). */
  time?: number;
  sources?: ChatSource[];
  error?: string;
};

type ChatProps = {
  /** Example questions shown before the conversation starts. */
  suggestions?: string[];
  greeting?: string;
  /** Heading of the copied or downloaded transcript, e.g. "Northwind Hosting support chat". */
  transcriptTitle?: string;
};

export function Chat({ suggestions = [], greeting, transcriptTitle = "Support chat" }: ChatProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  // A ref, unlike state, updates instantly: it blocks a second send even within the same click.
  const busyRef = useRef(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Keep the newest message in view while the answer is typed out.
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages]);

  /** Update the assistant message that is currently being written (always the last one). */
  function updateLast(update: (m: Message) => Message) {
    setMessages((prev) => [...prev.slice(0, -1), update(prev[prev.length - 1])]);
  }

  async function send(question: string) {
    const text = question.trim();
    if (!text || busyRef.current) return; // nothing typed, or an answer is still coming
    busyRef.current = true;
    const history = conversationHistory(messages);

    setMessages((prev) => [...prev, { role: "user", content: text, time: Date.now() }, { role: "assistant", content: "" }]);
    setInput("");
    setBusy(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [...history, { role: "user", content: text }] }),
      });

      if (!res.ok || !res.body) {
        const { error } = await res.json().catch(() => ({ error: null }));
        throw new Error(error ?? "Sorry, something went wrong. Please try again.");
      }

      // The answer arrives as one JSON event per line; a line may be split across reads.
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (line.trim()) handleEvent(JSON.parse(line) as ChatEvent);
        }
      }
    } catch (err) {
      // fetch() throws a TypeError when the network is down or the server can't be reached.
      const message =
        err instanceof TypeError
          ? "Couldn't reach the assistant. Check your connection and try again."
          : err instanceof Error
            ? err.message
            : "Sorry, something went wrong. Please try again.";
      // Never leave a half-finished answer behind: show only the error.
      updateLast((m) => ({ ...m, content: "", sources: undefined, error: message }));
    } finally {
      updateLast((m) => ({ ...m, time: Date.now() }));
      busyRef.current = false;
      setBusy(false);
    }
  }

  function handleEvent(event: ChatEvent) {
    if (event.type === "text") updateLast((m) => ({ ...m, content: m.content + event.text }));
    if (event.type === "sources") updateLast((m) => ({ ...m, sources: event.sources }));
    if (event.type === "reset") updateLast((m) => ({ ...m, content: "", sources: undefined }));
    // Never leave a half-finished answer behind: show only the error.
    if (event.type === "error") updateLast((m) => ({ ...m, content: "", sources: undefined, error: event.message }));
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      {messages.length > 0 && (
        <TranscriptActions
          getText={() => transcript(messages, transcriptTitle)}
          disabled={busy}
        />
      )}
      <div ref={scrollRef} className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6" aria-live="polite">
        {messages.length === 0 && (
          <div className="flex flex-col gap-4">
            {greeting && <p className="text-zinc-700">{greeting}</p>}
            {suggestions.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    onClick={() => send(s)}
                    className="rounded-full border border-zinc-300 px-3 py-1.5 text-left text-sm text-zinc-700 hover:border-zinc-900 hover:text-zinc-900"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {messages.map((m, i) =>
          m.role === "user" ? (
            <div key={i} className="flex flex-col items-end">
              <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-zinc-900 px-4 py-2 text-white">
                {m.content}
              </p>
              <Time time={m.time} />
            </div>
          ) : (
            <div key={i} className="max-w-[92%]">
              {m.content ? (
                <Markdown text={m.content} />
              ) : (
                !m.error && <TypingDots />
              )}
              {m.error && <p className="text-sm text-red-600">{m.error}</p>}
              {m.sources && m.sources.length > 0 && <SourceList sources={m.sources} />}
              <Time time={m.time} />
            </div>
          ),
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
        className="flex items-end gap-2 border-t border-zinc-200 p-3"
      >
        <label htmlFor="chat-input" className="sr-only">
          Your question
        </label>
        <textarea
          id="chat-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            // Enter sends; Shift+Enter adds a new line.
            // (Not while an input method is composing a character, e.g. for Japanese.)
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send(input);
            }
          }}
          rows={1}
          maxLength={MAX_QUESTION_CHARS}
          placeholder="Ask a question…"
          className="max-h-32 flex-1 resize-none rounded-xl border border-zinc-300 px-3 py-2 outline-none focus:border-zinc-900"
        />
        <button
          type="submit"
          disabled={busy || !input.trim()}
          className="rounded-xl bg-zinc-900 px-4 py-2 font-medium text-white disabled:opacity-40"
        >
          Send
        </button>
      </form>
    </div>
  );
}

/**
 * The recent conversation to send as context. A failed reply is left out but its
 * question is kept, so "you didn't answer my question, try again" can be resolved.
 */
function conversationHistory(messages: Message[]) {
  const history: { role: Message["role"]; content: string }[] = [];
  for (let i = 0; i + 1 < messages.length; i += 2) {
    const [question, reply] = [messages[i], messages[i + 1]];
    history.push({ role: "user", content: question.content });
    if (!reply.error && reply.content) history.push({ role: "assistant", content: reply.content });
  }
  return history.slice(-(MAX_HISTORY_MESSAGES - 1));
}

function formatTime(time: number) {
  return new Date(time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function Time({ time }: { time?: number }) {
  if (!time) return null;
  return (
    <time dateTime={new Date(time).toISOString()} className="mt-1 block text-xs text-zinc-400">
      {formatTime(time)}
    </time>
  );
}

/** The conversation as plain text, with the sources each answer cited. */
function transcript(messages: Message[], title: string) {
  const lines = [`${title} (${new Date().toLocaleDateString("en-GB", { dateStyle: "long" })})`, ""];
  for (const m of messages) {
    const time = m.time ? `[${formatTime(m.time)}] ` : "";
    const text = m.error ?? m.content;
    if (!text) continue;
    lines.push(`${time}${m.role === "user" ? "You" : "Assistant"}: ${text}`);
    for (const s of m.sources ?? []) lines.push(`  [${s.number}] ${s.documentName}`);
    lines.push("");
  }
  return lines.join("\n");
}

function TranscriptActions({ getText, disabled }: { getText: () => string; disabled: boolean }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(getText());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      download(); // the clipboard can be unavailable (e.g. on a page served without HTTPS)
    }
  }

  function download() {
    const url = URL.createObjectURL(new Blob([getText()], { type: "text/plain;charset=utf-8" }));
    const link = Object.assign(document.createElement("a"), {
      href: url,
      download: `conversation-${new Date().toISOString().slice(0, 10)}.txt`,
    });
    link.click();
    URL.revokeObjectURL(url);
  }

  const button = "rounded-md px-2 py-1 hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-40";
  return (
    <div className="flex justify-end gap-1 border-b border-zinc-200 px-3 py-1.5 text-xs text-zinc-600">
      <button type="button" onClick={copy} disabled={disabled} className={button}>
        {copied ? "Copied!" : "Copy conversation"}
      </button>
      <button type="button" onClick={download} disabled={disabled} className={button}>
        Download .txt
      </button>
    </div>
  );
}

function TypingDots() {
  return (
    <div className="flex gap-1 py-2" aria-label="The assistant is typing">
      {[0, 150, 300].map((delay) => (
        <span
          key={delay}
          className="size-2 animate-bounce rounded-full bg-zinc-400"
          style={{ animationDelay: `${delay}ms` }}
        />
      ))}
    </div>
  );
}
