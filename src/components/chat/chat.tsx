"use client";

import { useEffect, useId, useImperativeHandle, useRef, useState, type Ref } from "react";
import type { ChatMessage } from "@/lib/ai/types";
import type { ChatEvent, ChatSource } from "@/lib/chat-events";
import { MAX_HISTORY_MESSAGES, MAX_QUESTION_CHARS } from "@/lib/chat-request";
import { transcriptSourceLines } from "@/lib/sources";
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

/** Lets a parent ask a question on the customer's behalf (e.g. from a button on the page). */
export type ChatHandle = {
  ask: (question: string) => void;
  focusInput: () => void;
};

type ChatProps = {
  ref?: Ref<ChatHandle>;
  /** Example questions shown before the conversation starts. */
  suggestions?: string[];
  greeting?: string;
  /** Heading of the copied or downloaded transcript, e.g. "Northwind Hosting support chat". */
  transcriptTitle?: string;
};

/** Questions asked while an answer is still coming wait their turn; at most this many. */
const MAX_QUEUED = 3;

const GENERIC_ERROR = "Sorry, something went wrong. Please try again.";
const NETWORK_ERROR = "Couldn't reach the assistant. Check your connection and try again.";

/** An error message from the server, safe to show to the customer as is. */
class ServerError extends Error {}

export function Chat({ ref, suggestions = [], greeting, transcriptTitle = "Support chat" }: ChatProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [queued, setQueued] = useState<string[]>([]);
  // Refs, unlike state, update instantly: they block a second send even within the same click.
  const busyRef = useRef(false);
  const queueRef = useRef<string[]>([]);
  // Changes for each new request and on "New conversation", so a reply that is
  // still arriving for a cleared conversation is ignored.
  const requestRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  // Every question of this conversation, oldest first: lets the assistant answer
  // "what was my first question?" even after older messages are trimmed from the context.
  const askedRef = useRef<string[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  // Hidden pages stay in the DOM (Next.js keeps them for Back), so ids must be unique.
  const inputId = useId();

  useImperativeHandle(ref, () => ({
    ask: (question) => send(question),
    focusInput: () => inputRef.current?.focus(),
  }));

  // Keep the newest message in view while the answer is typed out.
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages]);

  function setQueue(questions: string[]) {
    queueRef.current = questions;
    setQueued(questions);
  }

  /** Ask a question now, or after the answer that is still coming. */
  async function send(question: string, history: ChatMessage[] = conversationHistory(messages)) {
    const text = question.trim();
    if (!text) return;
    if (busyRef.current) {
      const queue = queueRef.current;
      if (!queue.includes(text) && queue.length < MAX_QUEUED) setQueue([...queue, text]);
      return;
    }
    busyRef.current = true;
    setBusy(true);
    const id = ++requestRef.current;
    const controller = new AbortController();
    abortRef.current = controller;

    /** Update this question's reply (always the last message), unless the conversation was cleared. */
    const updateReply = (update: (m: Message) => Message) => {
      if (id !== requestRef.current) return;
      setMessages((prev) => [...prev.slice(0, -1), update(prev[prev.length - 1])]);
    };
    let reply = "";
    let failed = false;

    setMessages((prev) => [...prev, { role: "user", content: text, time: Date.now() }, { role: "assistant", content: "" }]);
    const earlierQuestions = askedRef.current;
    askedRef.current = [...earlierQuestions, text];

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [...history, { role: "user", content: text }], earlierQuestions }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        const { error } = await res.json().catch(() => ({ error: null }));
        throw new ServerError(error ?? GENERIC_ERROR);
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
          if (!line.trim()) continue;
          const event = JSON.parse(line) as ChatEvent;
          if (event.type === "text") {
            reply += event.text;
            updateReply((m) => ({ ...m, content: m.content + event.text }));
          }
          if (event.type === "sources") updateReply((m) => ({ ...m, sources: event.sources }));
          if (event.type === "reset") {
            reply = "";
            updateReply((m) => ({ ...m, content: "", sources: undefined }));
          }
          if (event.type === "error") {
            failed = true;
            // Never leave a half-finished answer behind: show only the error.
            updateReply((m) => ({ ...m, content: "", sources: undefined, error: event.message }));
          }
        }
      }
    } catch (err) {
      if (controller.signal.aborted) return; // "New conversation" was clicked
      failed = true;
      // fetch() throws a TypeError when the network is down or the server can't be reached.
      const message = err instanceof ServerError ? err.message : err instanceof TypeError ? NETWORK_ERROR : GENERIC_ERROR;
      updateReply((m) => ({ ...m, content: "", sources: undefined, error: message }));
    }

    if (id !== requestRef.current) return;
    updateReply((m) => ({ ...m, time: Date.now() }));
    abortRef.current = null;
    busyRef.current = false;
    setBusy(false);

    // Ask the next waiting question, with this exchange as context.
    const [next, ...rest] = queueRef.current;
    if (next) {
      setQueue(rest);
      const exchange: ChatMessage[] = [{ role: "user", content: text }];
      if (!failed && reply) exchange.push({ role: "assistant", content: reply });
      send(next, [...history, ...exchange].slice(-(MAX_HISTORY_MESSAGES - 1)));
    }
  }

  function newConversation() {
    requestRef.current++;
    abortRef.current?.abort();
    abortRef.current = null;
    busyRef.current = false;
    setBusy(false);
    setQueue([]);
    askedRef.current = [];
    setMessages([]);
    setInput("");
    inputRef.current?.focus();
  }

  function submit() {
    if (!input.trim()) return;
    send(input);
    setInput("");
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      {messages.length > 0 && (
        <div className="flex items-center gap-1 border-b border-zinc-200 px-3 py-1.5 text-xs text-zinc-600">
          <button type="button" onClick={newConversation} className={toolbarButton}>
            New conversation
          </button>
          <TranscriptActions getText={() => transcript(messages, transcriptTitle)} disabled={busy} />
        </div>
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
                    type="button"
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
              {/* Plain text: what the customer typed is never rendered as Markdown or HTML. */}
              <p className="max-w-[85%] whitespace-pre-wrap wrap-anywhere rounded-2xl rounded-br-sm bg-zinc-900 px-4 py-2 text-white">
                {m.content}
              </p>
              <Time time={m.time} />
            </div>
          ) : (
            <div key={i} className="max-w-[92%] wrap-break-word">
              {m.content ? <Markdown text={m.content} /> : !m.error && <TypingDots />}
              {m.error && <p className="text-sm text-red-600">{m.error}</p>}
              {m.sources && m.sources.length > 0 && <SourceList sources={m.sources} />}
              <Time time={m.time} />
            </div>
          ),
        )}
      </div>

      {queued.length > 0 && (
        <div className="border-t border-zinc-200 px-3 py-2 text-xs text-zinc-600">
          <p className="mb-1 font-medium">Asking next:</p>
          <ul className="space-y-1">
            {queued.map((q) => (
              <li key={q} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate">{q}</span>
                <button
                  type="button"
                  onClick={() => setQueue(queueRef.current.filter((x) => x !== q))}
                  className={toolbarButton}
                  aria-label={`Don't ask: ${q}`}
                >
                  Cancel
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="flex items-end gap-2 border-t border-zinc-200 p-3"
      >
        <label htmlFor={inputId} className="sr-only">
          Your question
        </label>
        <textarea
          id={inputId}
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            // Enter sends; Shift+Enter adds a new line.
            // (Not while an input method is composing a character, e.g. for Japanese.)
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
          }}
          rows={1}
          maxLength={MAX_QUESTION_CHARS}
          placeholder="Ask a question…"
          className="max-h-32 min-w-0 flex-1 resize-none rounded-xl border border-zinc-300 px-3 py-2 outline-none focus:border-zinc-900"
        />
        <button
          type="submit"
          disabled={!input.trim()}
          className="rounded-xl bg-zinc-900 px-4 py-2 font-medium text-white disabled:opacity-40"
        >
          Send
        </button>
      </form>
      <p className="px-3 pb-2 text-[11px] leading-snug text-zinc-500">
        Messages are sent to Google&apos;s Gemini API. On the free tier Google may use them to improve its
        models, so don&apos;t share personal or confidential information.
      </p>
    </div>
  );
}

const toolbarButton = "rounded-md px-2 py-1 hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-40";

/**
 * The recent conversation to send as context. A failed reply is left out but its
 * question is kept, so "you didn't answer my question, try again" can be resolved.
 */
function conversationHistory(messages: Message[]): ChatMessage[] {
  const history: ChatMessage[] = [];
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
    const sources = transcriptSourceLines(m.sources ?? []);
    if (sources.length) lines.push("Sources:", ...sources.map((s) => `  ${s}`));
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

  return (
    <div className="ml-auto flex gap-1">
      <button type="button" onClick={copy} disabled={disabled} className={toolbarButton}>
        {copied ? "Copied!" : "Copy conversation"}
      </button>
      <button type="button" onClick={download} disabled={disabled} className={toolbarButton}>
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
