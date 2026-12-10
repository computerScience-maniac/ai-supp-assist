-- AI Support Assistant — database schema
-- Run this once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
-- It is safe to run again: every statement checks whether the object already exists.

-- 1. pgvector: lets Postgres store embeddings and search them by similarity.
create extension if not exists vector with schema extensions;

-- 2. One row per uploaded file.
create table if not exists public.documents (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  status      text not null default 'processing'
              check (status in ('processing', 'ready', 'failed')),
  error       text,                       -- why processing failed, if it did
  chunk_count integer not null default 0,
  created_at  timestamptz not null default now()
);

-- 3. One row per text chunk, with its embedding.
--    768 dimensions = the size we request from Gemini's embedding model.
create table if not exists public.chunks (
  id          bigint generated always as identity primary key,
  document_id uuid not null references public.documents (id) on delete cascade,
  chunk_index integer not null,           -- position of the chunk in its document
  content     text not null,
  embedding   extensions.vector(768) not null
);

create index if not exists chunks_document_id_idx on public.chunks (document_id);

-- Fast approximate similarity search (cosine distance).
create index if not exists chunks_embedding_idx
  on public.chunks using hnsw (embedding extensions.vector_cosine_ops);

-- 4. Security: turn on Row Level Security with no policies.
--    The public "anon" key can then read or write nothing.
--    Only our server, using the secret service-role key, can access these tables.
alter table public.documents enable row level security;
alter table public.chunks    enable row level security;

-- 5. Search function: returns the chunks most similar to a question's embedding.
--    similarity is 1 for identical meaning and drops toward 0 for unrelated text.
create or replace function public.match_chunks(
  query_embedding extensions.vector(768),
  match_count     integer default 5,
  min_similarity  double precision default 0.5
)
returns table (
  id            bigint,
  document_id   uuid,
  document_name text,
  content       text,
  similarity    double precision
)
language sql
stable
set search_path = public, extensions
as $$
  select
    c.id,
    c.document_id,
    d.name as document_name,
    c.content,
    1 - (c.embedding <=> query_embedding) as similarity
  from chunks c
  join documents d on d.id = c.document_id
  where d.status = 'ready'
    and 1 - (c.embedding <=> query_embedding) >= min_similarity
  order by c.embedding <=> query_embedding
  limit match_count;
$$;

-- Only the server (service role) may call the search function.
revoke execute on function public.match_chunks(extensions.vector, integer, double precision)
  from public, anon, authenticated;
grant execute on function public.match_chunks(extensions.vector, integer, double precision)
  to service_role;

-- ---------------------------------------------------------------------------
-- 6. Answer cache: stored answers to the example questions shown on the site,
--    so the buttons visitors click most cost no AI quota and work even when
--    the daily quota is used up.
create table if not exists public.answer_cache (
  question   text primary key,              -- the question, normalized (lowercase, single spaces)
  events     jsonb not null,                -- the streamed answer: text and sources
  created_at timestamptz not null default now()
);

alter table public.answer_cache enable row level security;

-- Any change to the documents makes every stored answer outdated: clear them all.
create or replace function public.clear_answer_cache()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  delete from answer_cache where true;
  return null;
end;
$$;

drop trigger if exists documents_clear_answer_cache on public.documents;
create trigger documents_clear_answer_cache
  after insert or update or delete on public.documents
  for each statement execute function public.clear_answer_cache();

-- 7. Rate limiting: counts requests per visitor in fixed time windows.
--    Visitors are identified by a hash of their IP address, never the address itself.
create table if not exists public.rate_limits (
  key          text not null,               -- e.g. "chat:minute:<hash>"
  window_start timestamptz not null,
  count        integer not null default 0,
  primary key (key, window_start)
);

alter table public.rate_limits enable row level security;

-- Adds one request to the visitor's current window and returns the new count.
-- One atomic statement, so simultaneous requests are all counted.
create or replace function public.hit_rate_limit(p_key text, p_window_seconds integer)
returns integer
language plpgsql
set search_path = public
as $$
declare
  current_window timestamptz :=
    to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  new_count integer;
begin
  insert into rate_limits (key, window_start, count)
  values (p_key, current_window, 1)
  on conflict (key, window_start) do update set count = rate_limits.count + 1
  returning count into new_count;

  -- Now and then, forget windows older than two days.
  if random() < 0.01 then
    delete from rate_limits where window_start < now() - interval '2 days';
  end if;

  return new_count;
end;
$$;

revoke execute on function public.hit_rate_limit(text, integer) from public, anon, authenticated;
grant execute on function public.hit_rate_limit(text, integer) to service_role;
revoke execute on function public.clear_answer_cache() from public, anon, authenticated;
