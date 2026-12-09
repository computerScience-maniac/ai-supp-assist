/**
 * Checks that the database is set up correctly.
 *
 * Run with:  npm run check:db
 *
 * It creates a temporary test document with one fake chunk, searches for it
 * with match_chunks, then deletes it again. Nothing is left behind.
 */
import nextEnv from "@next/env";
import { createClient } from "@supabase/supabase-js";

nextEnv.loadEnvConfig(process.cwd());

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("✗ SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing from .env.local");
  process.exit(1);
}

const supabase = createClient(url, key, { auth: { persistSession: false } });

// A fake 768-dimension embedding: all values equal, so it matches itself perfectly.
const fakeEmbedding = JSON.stringify(Array(768).fill(0.1));

async function main() {
  // 1. Create a test document.
  const { data: doc, error: docError } = await supabase
    .from("documents")
    .insert({ name: "__db_check__.txt", status: "ready", chunk_count: 1 })
    .select()
    .single();
  if (docError) throw new Error(`Could not insert into "documents": ${docError.message}`);
  console.log("✓ documents table works");

  try {
    // 2. Add one chunk with an embedding.
    const { error: chunkError } = await supabase.from("chunks").insert({
      document_id: doc.id,
      chunk_index: 0,
      content: "Database check chunk.",
      embedding: fakeEmbedding,
    });
    if (chunkError) throw new Error(`Could not insert into "chunks": ${chunkError.message}`);
    console.log("✓ chunks table works (768-dimension embeddings)");

    // 3. Search with the same embedding: the chunk should come back as a near-perfect match.
    const { data: matches, error: matchError } = await supabase.rpc("match_chunks", {
      query_embedding: fakeEmbedding,
      match_count: 1,
      min_similarity: 0.9,
    });
    if (matchError) throw new Error(`match_chunks failed: ${matchError.message}`);
    if (!matches?.length || matches[0].document_id !== doc.id) {
      throw new Error("match_chunks did not return the test chunk.");
    }
    console.log(`✓ match_chunks works (similarity ${Number(matches[0].similarity).toFixed(3)})`);
  } finally {
    // 4. Clean up. Deleting the document also deletes its chunks (on delete cascade).
    await supabase.from("documents").delete().eq("id", doc.id);
    console.log("✓ test data cleaned up");
  }

  console.log("\nDatabase is ready.");
}

main().catch((err) => {
  console.error(`✗ ${err instanceof Error ? err.message : err}`);
  console.error("  Did you run supabase/schema.sql in the Supabase SQL Editor?");
  process.exit(1);
});
