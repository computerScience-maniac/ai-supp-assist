"use client";

import { useState } from "react";
import type { ChatSource } from "@/lib/chat-events";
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
        <span className="font-medium text-zinc-800">{documentTitle(source.documentName)}</span>
        <span className="ml-auto text-xs text-zinc-500">{open ? "Hide passage" : "Show passage"}</span>
      </button>
      {/* Collapsed: a short preview. Open: the whole passage. */}
      <blockquote
        className={`border-t border-zinc-200 px-3 py-2 text-zinc-600 ${open ? "" : "line-clamp-3"}`}
      >
        <Markdown text={source.content} compact />
      </blockquote>
    </li>
  );
}

/** "refund-policy.md" -> "Refund policy" */
function documentTitle(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim();
  return base.charAt(0).toUpperCase() + base.slice(1);
}
