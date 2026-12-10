"use client";

import { useState } from "react";
import type { ChatSource } from "@/lib/chat-events";
import { passageBody, sourceLabel } from "@/lib/sources";
import { Markdown, SourceMarker } from "./markdown";

/** The document passages an answer is based on, shown under the answer. */
export function SourceList({ sources }: { sources: ChatSource[] }) {
  return (
    <div className="mt-3">
      <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-zinc-500">Sources</p>
      <ul className="space-y-2">
        {sources.map((s) => (
          <SourceItem key={s.number} source={s} />
        ))}
      </ul>
    </div>
  );
}

function SourceItem({ source }: { source: ChatSource }) {
  const [open, setOpen] = useState(false);

  return (
    <li className="rounded-lg border border-zinc-200 bg-zinc-50 text-sm">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-3 py-2 text-left"
      >
        <SourceMarker number={source.number} />
        <span className="min-w-0 font-medium text-zinc-800">{sourceLabel(source)}</span>
        <span className="ml-auto shrink-0 text-xs text-zinc-500">{open ? "Hide passage" : "Show passage"}</span>
      </button>
      {/*
        Collapsed: about three lines, fading out at the bottom. The height limit is on an
        inner box without padding, so no part of a fourth line shows below it.
      */}
      <blockquote className="border-t border-zinc-200 px-3 py-2 text-zinc-600">
        <div
          className={
            open ? "" : "max-h-[3.75rem] overflow-hidden [mask-image:linear-gradient(to_bottom,black_55%,transparent)]"
          }
        >
          <Markdown text={passageBody(source.content)} compact />
        </div>
      </blockquote>
    </li>
  );
}
