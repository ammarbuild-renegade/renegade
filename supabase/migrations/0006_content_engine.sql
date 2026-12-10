-- ===========================================================================
-- Phase 4: the content engine.
--
-- Four tables, one column added to pov_items, and one function.
--
-- transcripts is deliberately NOT part of source_documents. The rule that
-- transcripts are mined for substance and never used as a style example is
-- enforced here, by the schema, rather than by everyone remembering it: the
-- gold set query cannot see a transcript, embedSourceDocument cannot be
-- pointed at one, and match_past_posts cannot return one.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. transcripts - the interview, as text.
-- ---------------------------------------------------------------------------
create table transcripts (
  id             uuid primary key default gen_random_uuid(),
  client_id      uuid not null references clients(id) on delete cascade,

  storage_path   text not null,
  filename       text not null,
  source_format  text not null check (source_format in ('vtt', 'txt', 'docx')),

  -- The cleaned text, after cue numbers and timestamps are stripped. What the
  -- extraction prompt actually sees. Stored rather than re-parsed so a prompt
  -- change can be re-run without re-reading the file.
  content        text not null,

  -- Null until extraction has succeeded. This is the retry affordance: a
  -- transcript with a storage_path and no processed_at is one the operator can
  -- process again, and is visibly different from one nobody has uploaded.
  processed_at   timestamptz,
  item_count     int,

  created_at     timestamptz not null default now()
);

create index transcripts_client_idx on transcripts(client_id, created_at desc);

alter table transcripts enable row level security;

create policy "operator manages own client transcripts"
  on transcripts for all
  using    ( operator_owns_client(client_id) )
  with check ( operator_owns_client(client_id) );

-- No client policy. A client reading back the raw transcript of their own
-- interview sounds harmless and is not: it is a verbatim record of an
-- unguarded conversation, and the product's promise is that the operator
-- edits what comes out of it.

-- ---------------------------------------------------------------------------
-- 2. pov_items gains a transcript link.
--
-- The decision flagged in section 4.3 of the build guide. pov_items.source_id
-- references source_documents, and a transcript deliberately is not one - so
-- without this column, an insight extracted from an interview has nothing
-- recording which interview. post_sources traces a post back to a vault item;
-- this traces the vault item back to the conversation. Without both halves the
-- traceability claim has a gap in the middle.
--
-- Nullable because vault items can also be added by hand, and those have no
-- transcript. The check keeps a row from claiming both origins at once.
-- ---------------------------------------------------------------------------
alter table pov_items
  add column transcript_id uuid references transcripts(id) on delete set null;

alter table pov_items
  add constraint pov_items_one_origin
  check (source_id is null or transcript_id is null);

create index pov_items_transcript_idx on pov_items(transcript_id);

-- ---------------------------------------------------------------------------
-- 3. posts
-- ---------------------------------------------------------------------------
create table posts (
  id            uuid primary key default gen_random_uuid(),
  client_id     uuid not null references clients(id) on delete cascade,
  pillar_id     uuid references pillars(id) on delete set null,

  content       text not null,
  hook          text,
  format        text,

  status        text not null default 'draft'
                check (status in ('draft', 'qa', 'review',
                                  'approved', 'scheduled', 'published')),

  -- Phase 5 mails this. Unique so a token is never shared between two posts,
  -- and nullable because a draft has no reason to carry one yet.
  review_token  text unique,

  created_at    timestamptz not null default now(),
  edited_at     timestamptz
);

create index posts_client_idx on posts(client_id, created_at desc);

alter table posts enable row level security;

create policy "operator manages own client posts"
  on posts for all
  using    ( operator_owns_client(client_id) )
  with check ( operator_owns_client(client_id) );

-- Rule 9: a client sees their own posts, and only from review onward. A draft
-- is the operator's working copy.
create policy "client user reads own posts from review onward"
  on posts for select
  using (
    status in ('review', 'approved', 'scheduled', 'published')
    and exists (select 1 from client_users cu
                where cu.client_id = posts.client_id and cu.id = auth.uid())
  );

-- ---------------------------------------------------------------------------
-- 4. post_drafts - both models' attempts, and which one was kept.
--
-- This table is a measurement instrument, not a feature. CLAUDE.md routes
-- drafting to both providers and asks for the operator's choice to be logged,
-- because "the operator picked Claude 61% of the time" is a result the final
-- report can state. Without somewhere to put it, the comparison happens on
-- screen and the data is gone the moment they click.
-- ---------------------------------------------------------------------------
create table post_drafts (
  id          uuid primary key default gen_random_uuid(),

  -- Rule 1: every table carries client_id. It is reachable through post_id,
  -- but a policy that has to join to find out who owns a row is a policy that
  -- gets written wrong.
  client_id   uuid not null references clients(id) on delete cascade,
  post_id     uuid not null references posts(id) on delete cascade,

  provider    text not null check (provider in ('claude', 'openai')),
  model       text not null,
  content     text not null,
  chosen      boolean not null default false,

  created_at  timestamptz not null default now()
);

create index post_drafts_post_idx on post_drafts(post_id);

alter table post_drafts enable row level security;

create policy "operator manages own client post drafts"
  on post_drafts for all
  using    ( operator_owns_client(client_id) )
  with check ( operator_owns_client(client_id) );

-- No client policy, on purpose. The draft that was not chosen is editorial
-- workings. Showing it to the client invites them to ask for it.

-- ---------------------------------------------------------------------------
-- 5. post_sources - what each post was built from.
--
-- Many-to-many and it stays that way. CLAUDE.md says not to simplify this to
-- a single foreign key: a post draws on several vault items, and this table
-- is the whole traceability claim. It is also what the jury will ask to see.
-- ---------------------------------------------------------------------------
create table post_sources (
  post_id    uuid not null references posts(id) on delete cascade,
  pov_id     uuid not null references pov_items(id) on delete cascade,
  client_id  uuid not null references clients(id) on delete cascade,

  primary key (post_id, pov_id)
);

create index post_sources_pov_idx on post_sources(pov_id);

alter table post_sources enable row level security;

create policy "operator manages own client post sources"
  on post_sources for all
  using    ( operator_owns_client(client_id) )
  with check ( operator_owns_client(client_id) );

-- ---------------------------------------------------------------------------
-- 6. The retrieval index and function.
--
-- hnsw rather than ivfflat: ivfflat needs rows present when the index is built
-- so it can pick its lists, and ours is empty at migration time. hnsw is not.
-- ---------------------------------------------------------------------------
create index source_documents_embedding_idx
  on source_documents
  using hnsw (embedding extensions.vector_cosine_ops);

-- The only similarity query in FYP-1.
--
-- NOT security definer. A definer function runs as its owner and would bypass
-- row-level security on source_documents entirely - one wrong client_id
-- argument and it returns another operator's posts. Left as invoker so the
-- policy is still the thing deciding, and p_client_id is a filter rather than
-- the authorisation.
--
-- The type filter is a second guard, with the same reasoning as the gold set:
-- a reference post must never come back from here, and relying on "we only
-- ever embed past posts" means relying on a comment in another file.
create or replace function match_past_posts(
  p_client_id uuid,
  p_embedding extensions.vector(1536),
  p_limit     int default 3
)
returns table (id uuid, content text, similarity double precision)
language sql
stable
set search_path = public, extensions
as $$
  select sd.id,
         sd.content,
         1 - (sd.embedding <=> p_embedding) as similarity
  from source_documents sd
  where sd.client_id = p_client_id
    and sd.type = 'past_post'
    and sd.embedding is not null
  order by sd.embedding <=> p_embedding
  limit greatest(coalesce(p_limit, 3), 0);
$$;
