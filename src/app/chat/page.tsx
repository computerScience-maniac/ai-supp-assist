import type { Metadata } from "next";
import { Chat } from "@/components/chat/chat";
import { COMPANY } from "@/lib/company";

export const metadata: Metadata = {
  title: `Support chat · ${COMPANY.name}`,
};

export default function ChatPage() {
  return (
    <main className="mx-auto flex h-dvh w-full max-w-2xl flex-col px-4 py-6">
      <header className="mb-4">
        <h1 className="text-xl font-semibold tracking-tight">{COMPANY.name} support</h1>
        <p className="text-sm text-zinc-600">Answers come only from our documentation, with sources.</p>
      </header>
      <div className="min-h-0 flex-1 rounded-2xl border border-zinc-200 bg-white shadow-sm">
        <Chat
          transcriptTitle={`${COMPANY.name} support chat`}
          greeting={`Hi! I can answer questions about ${COMPANY.name}'s plans, billing, refunds and setup.`}
          suggestions={[
            "Can I get a refund after 20 days?",
            "How much does the Business plan cost?",
            "Do you offer phone support?",
          ]}
        />
      </div>
    </main>
  );
}
