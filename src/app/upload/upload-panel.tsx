"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ACCEPT_ATTRIBUTE } from "@/lib/file-types";
import { logout } from "./actions";

type DocumentStatus = "processing" | "ready" | "failed";

type DocumentRow = {
  id: string;
  name: string;
  status: DocumentStatus;
  error: string | null;
  chunk_count: number;
  created_at: string;
};

const POLL_INTERVAL_MS = 2000;

export function UploadPanel() {
  const [documents, setDocuments] = useState<DocumentRow[] | null>(null);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => {
    const res = await fetch("/api/documents", { cache: "no-store" });
    if (res.ok) setDocuments((await res.json()).documents);
  }, []);

  // Load the list once on open.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading data on mount
    refresh();
  }, [refresh]);

  // While any document is processing, check again every few seconds.
  const anyProcessing = documents?.some((d) => d.status === "processing") ?? false;
  useEffect(() => {
    if (!anyProcessing) return;
    const timer = setInterval(refresh, POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [anyProcessing, refresh]);

  async function handleUpload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const files = Array.from(fileInput.current?.files ?? []);
    if (!files.length) return;

    setUploading(true);
    setMessage(null);
    const errors: string[] = [];

    // One request per file, so one bad file doesn't block the others.
    for (const file of files) {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/documents", { method: "POST", body });
      if (!res.ok) {
        const { error } = await res.json().catch(() => ({ error: "Upload failed." }));
        errors.push(`${file.name}: ${error}`);
      }
    }

    setUploading(false);
    if (fileInput.current) fileInput.current.value = "";
    setMessage(errors.length ? errors.join("\n") : null);
    await refresh();
  }

  return (
    <div className="flex flex-col gap-8">
      <form
        onSubmit={handleUpload}
        className="flex flex-col gap-3 rounded-xl border border-dashed border-zinc-300 p-6"
      >
        <label htmlFor="files" className="text-sm font-medium">
          Add documents <span className="font-normal text-zinc-500">(PDF, TXT or Markdown, max 4 MB)</span>
        </label>
        <input
          id="files"
          ref={fileInput}
          type="file"
          multiple
          accept={ACCEPT_ATTRIBUTE}
          required
          className="text-sm file:mr-3 file:rounded-md file:border-0 file:bg-zinc-100 file:px-3 file:py-1.5 file:text-sm file:font-medium hover:file:bg-zinc-200"
        />
        <button
          type="submit"
          disabled={uploading}
          className="self-start rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {uploading ? "Uploading…" : "Upload"}
        </button>
        {message && <p className="whitespace-pre-line text-sm text-red-600">{message}</p>}
      </form>

      <section>
        <h2 className="mb-3 text-sm font-medium text-zinc-500">Documents</h2>
        {documents === null ? (
          <p className="text-sm text-zinc-500">Loading…</p>
        ) : documents.length === 0 ? (
          <p className="text-sm text-zinc-500">No documents yet.</p>
        ) : (
          <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200">
            {documents.map((doc) => (
              <li key={doc.id} className="flex items-start justify-between gap-4 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate font-medium">{doc.name}</p>
                  <p className="text-xs text-zinc-500">
                    {new Date(doc.created_at).toLocaleString()}
                    {doc.status === "ready" && ` · ${doc.chunk_count} chunks`}
                  </p>
                  {doc.status === "failed" && doc.error && (
                    <p className="mt-1 text-xs text-red-600">{doc.error}</p>
                  )}
                </div>
                <StatusBadge status={doc.status} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <form action={logout}>
        <button type="submit" className="text-sm text-zinc-500 underline hover:text-zinc-900">
          Lock upload page
        </button>
      </form>
    </div>
  );
}

const BADGE_STYLES: Record<DocumentStatus, string> = {
  processing: "bg-amber-100 text-amber-800",
  ready: "bg-emerald-100 text-emerald-800",
  failed: "bg-red-100 text-red-800",
};

function StatusBadge({ status }: { status: DocumentStatus }) {
  return (
    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${BADGE_STYLES[status]}`}>
      {status}
    </span>
  );
}
