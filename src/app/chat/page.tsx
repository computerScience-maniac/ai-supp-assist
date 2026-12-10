import type { Metadata } from "next";
import { Chat } from "@/components/chat/chat";
import { CHAT_GREETING, CHAT_SUGGESTIONS, COMPANY } from "@/lib/company";

export const metadata: Metadata = {
  title: `Support chat · ${COMPANY.name}`,
};

export default function ChatPage() {
  return (
    <main className="mx-auto flex h-dvh w-full max-w-2xl flex-col px-4 py-6">
      <header className="mb-4 flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold tracking-tight">{COMPANY.name} support</h1>
          <p className="text-sm text-zinc-600">Answers come only from our documentation, with sources.</p>
        </div>
        {/* A plain <a> on purpose, like the link that leads here: see the landing page's footer. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/" className="shrink-0 pt-1 text-sm text-zinc-600 underline-offset-4 hover:text-zinc-900 hover:underline">
          ← Back to site
        </a>
      </header>
      <div className="min-h-0 flex-1 rounded-2xl border border-zinc-200 bg-white shadow-sm">
        <Chat
          transcriptTitle={`${COMPANY.name} support chat`}
          greeting={CHAT_GREETING}
          suggestions={CHAT_SUGGESTIONS}
        />
      </div>
    </main>
  );
}
