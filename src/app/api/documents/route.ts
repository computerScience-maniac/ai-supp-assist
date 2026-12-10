import { after } from "next/server";
import { createDocument, listDocuments } from "@/lib/documents";
import { isAllowedFile, MAX_FILE_BYTES, ALLOWED_EXTENSIONS } from "@/lib/file-types";
import { processDocument } from "@/lib/ingest";
import { isUploadAuthorized } from "@/lib/upload-auth";

// Processing runs after the response is sent (see `after` below), within this time limit.
export const maxDuration = 60;

function jsonError(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

/** List uploaded documents with their status. */
export async function GET() {
  if (!(await isUploadAuthorized())) return jsonError("Not authorized.", 401);

  const documents = await listDocuments();
  return Response.json({ documents });
}

/** Upload one file. Returns immediately; processing continues in the background. */
export async function POST(request: Request) {
  if (!(await isUploadAuthorized())) return jsonError("Not authorized.", 401);

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return jsonError("No file received.", 400);

  const name = file.name.trim().slice(0, 200);
  if (!isAllowedFile(name)) {
    return jsonError(`Only ${ALLOWED_EXTENSIONS.join(", ")} files are allowed.`, 400);
  }
  if (file.size === 0) return jsonError("This file is empty.", 400);
  if (file.size > MAX_FILE_BYTES) {
    return jsonError(`Files must be under ${MAX_FILE_BYTES / 1024 / 1024} MB.`, 400);
  }

  const data = new Uint8Array(await file.arrayBuffer());
  const document = await createDocument(name);

  // Respond now; extract, chunk and embed after the response is sent.
  after(() => processDocument(document.id, name, data));

  return Response.json({ document }, { status: 202 });
}
