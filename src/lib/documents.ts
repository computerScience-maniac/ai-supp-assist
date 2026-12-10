import "server-only";
import { getSupabase } from "@/lib/supabase";

export type DocumentStatus = "processing" | "ready" | "failed";

export type DocumentRecord = {
  id: string;
  name: string;
  status: DocumentStatus;
  error: string | null;
  chunk_count: number;
  created_at: string;
};

const COLUMNS = "id, name, status, error, chunk_count, created_at";

export async function listDocuments(): Promise<DocumentRecord[]> {
  const { data, error } = await getSupabase()
    .from("documents")
    .select(COLUMNS)
    .order("created_at", { ascending: false });

  if (error) throw new Error(`Could not load documents: ${error.message}`);
  return data;
}

/** Creates the document row in "processing" state, before its text is processed. */
export async function createDocument(name: string): Promise<DocumentRecord> {
  const { data, error } = await getSupabase()
    .from("documents")
    .insert({ name, status: "processing" })
    .select(COLUMNS)
    .single();

  if (error) throw new Error(`Could not create document: ${error.message}`);
  return data;
}

export async function getDocument(id: string): Promise<DocumentRecord | null> {
  const { data, error } = await getSupabase()
    .from("documents")
    .select(COLUMNS)
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error(`Could not load document: ${error.message}`);
  return data;
}

/** Deletes documents (and, through the database cascade, their chunks) with this name. */
export async function deleteDocumentsByName(name: string): Promise<void> {
  const { error } = await getSupabase().from("documents").delete().eq("name", name);
  if (error) throw new Error(`Could not delete document: ${error.message}`);
}
