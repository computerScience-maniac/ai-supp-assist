"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Chat, type ChatHandle } from "@/components/chat/chat";
import { CHAT_GREETING, CHAT_SUGGESTIONS, COMPANY } from "@/lib/company";

/**
 * The support chat as a floating widget: a button in the corner that opens a
 * chat panel. On a large screen the panel floats beside the page, which stays
 * usable; on a phone (or any short screen, like a phone in landscape) it fills
 * the screen. Buttons anywhere on the page can open it with <AskButton>,
 * optionally asking a question straight away.
 */

const OPEN_EVENT = "support-chat:open";
type OpenDetail = { question?: string };

export function ChatWidget() {
  const [open, setOpen] = useState(false);
  const chatRef = useRef<ChatHandle>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  // Where keyboard focus was before the panel opened; it goes back there on close.
  const returnFocusRef = useRef<HTMLElement | null>(null);

  function openPanel(question?: string) {
    if (!open) returnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setOpen(true);
    if (question) {
      chatRef.current?.ask(question);
      // Into the panel, but not into the text box: on a phone that would cover the answer with the keyboard.
      requestAnimationFrame(() => panelRef.current?.focus());
    } else {
      requestAnimationFrame(() => chatRef.current?.focusInput());
    }
  }

  function closePanel() {
    setOpen(false);
    const target = returnFocusRef.current?.isConnected ? returnFocusRef.current : toggleRef.current;
    requestAnimationFrame(() => target?.focus());
  }

  // Event handlers registered once, reading the latest open/close functions.
  const handlers = useRef({ openPanel, closePanel, open });
  useEffect(() => {
    handlers.current = { openPanel, closePanel, open };
  });

  useEffect(() => {
    function onOpen(event: Event) {
      handlers.current.openPanel((event as CustomEvent<OpenDetail>).detail?.question);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && handlers.current.open) handlers.current.closePanel();
    }
    window.addEventListener(OPEN_EVENT, onOpen);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener(OPEN_EVENT, onOpen);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <>
      {/* Kept mounted while closed, so the conversation survives closing the panel. */}
      <div
        ref={panelRef}
        role="dialog"
        aria-label={`${COMPANY.name} support chat`}
        tabIndex={-1}
        hidden={!open}
        className="fixed inset-0 z-50 flex flex-col bg-white outline-none panel:inset-auto panel:right-6 panel:bottom-24 panel:h-[min(640px,calc(100dvh-8rem))] panel:w-[400px] panel:rounded-2xl panel:border panel:border-zinc-200 panel:shadow-2xl"
      >
        <div className="flex items-center gap-3 bg-zinc-900 px-4 py-3 text-white panel:rounded-t-2xl">
          <span className="size-2.5 rounded-full bg-emerald-400" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{COMPANY.name} support</p>
            <p className="text-xs text-zinc-300">AI assistant · answers from our documentation</p>
          </div>
          <button
            type="button"
            onClick={closePanel}
            className="rounded-md p-1.5 text-zinc-300 hover:bg-white/10 hover:text-white"
            aria-label="Close chat"
          >
            <CloseIcon />
          </button>
        </div>
        <div className="min-h-0 flex-1">
          <Chat
            ref={chatRef}
            greeting={CHAT_GREETING}
            suggestions={CHAT_SUGGESTIONS}
            transcriptTitle={`${COMPANY.name} support chat`}
          />
        </div>
      </div>

      <button
        ref={toggleRef}
        type="button"
        onClick={() => (open ? closePanel() : openPanel())}
        aria-expanded={open}
        aria-label={open ? "Close support chat" : "Open support chat"}
        className={`fixed right-6 bottom-6 z-50 items-center gap-2 rounded-full bg-zinc-900 px-5 py-3.5 font-medium text-white shadow-lg hover:bg-zinc-700 ${open ? "hidden panel:flex" : "flex"}`}
      >
        {open ? <CloseIcon /> : <ChatIcon />}
        <span>{open ? "Close" : "Ask a question"}</span>
      </button>
    </>
  );
}

/** A button that opens the chat widget, and asks `question` if given. */
export function AskButton({
  question,
  className,
  children,
}: {
  question?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={className}
      onClick={() => window.dispatchEvent(new CustomEvent<OpenDetail>(OPEN_EVENT, { detail: { question } }))}
    >
      {children}
    </button>
  );
}

function ChatIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M7 8h10M7 12h6m-8 8 3.5-3H19a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h0v3Z" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
      <path strokeLinecap="round" d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}
