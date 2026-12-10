/**
 * Loads the Northwind Hosting sample documents into the knowledge base.
 *
 * Run with:  npm run seed
 *
 * Safe to run again: a document with the same name is replaced, not duplicated.
 */
import { loadEnvConfig } from "@next/env";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { createDocument, deleteDocumentsByName, getDocument } from "@/lib/documents";
import { processDocument } from "@/lib/ingest";

loadEnvConfig(process.cwd(), true, { info() {}, error() {} });

const CONTENT_DIR = path.join(process.cwd(), "content", "northwind");

async function main() {
  const files = (await readdir(CONTENT_DIR)).filter((f) => f.endsWith(".md")).sort();
  console.log(`Seeding ${files.length} documents from content/northwind/\n`);

  let failures = 0;
  for (const file of files) {
    const data = new Uint8Array(await readFile(path.join(CONTENT_DIR, file)));

    await deleteDocumentsByName(file);
    const doc = await createDocument(file);
    await processDocument(doc.id, file, data);

    const result = await getDocument(doc.id);
    if (result?.status === "ready") {
      console.log(`✓ ${file} (${result.chunk_count} chunks)`);
    } else {
      failures++;
      console.log(`✗ ${file}: ${result?.error ?? "unknown error"}`);
    }
  }

  if (failures) {
    console.error(`\n${failures} document(s) failed.`);
    process.exit(1);
  }
  console.log("\nKnowledge base is ready.");
}

main().catch((err) => {
  console.error(`✗ ${err instanceof Error ? err.message : err}`);
  process.exit(1);
});
