import type { Metadata } from "next";
import { Suspense } from "react";
import { isUploadAuthorized } from "@/lib/upload-auth";
import { LoginForm } from "./login-form";
import { UploadPanel } from "./upload-panel";

export const metadata: Metadata = {
  title: "Upload documents · AI Support Assistant",
  robots: { index: false }, // keep this admin page out of search engines
};

export default function UploadPage() {
  return (
    <main className="mx-auto w-full max-w-2xl px-6 py-12">
      <h1 className="text-2xl font-semibold tracking-tight">Knowledge base</h1>
      <p className="mt-1 text-sm text-zinc-600">
        Upload the documents the assistant is allowed to answer from.
      </p>

      <div className="mt-8">
        {/* Reading the login cookie happens at request time, inside this boundary. */}
        <Suspense fallback={<p className="text-sm text-zinc-500">Loading…</p>}>
          <UploadGate />
        </Suspense>
      </div>
    </main>
  );
}

async function UploadGate() {
  return (await isUploadAuthorized()) ? <UploadPanel /> : <LoginForm />;
}
