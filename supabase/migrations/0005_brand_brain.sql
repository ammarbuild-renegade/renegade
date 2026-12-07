-- ===========================================================================
-- Phase 3: the Brand Brain.
--
-- Four tables. Three are one-per-client; pov_items and pillars are many.
-- Every one is a draft the operator edits, so each carries edited_at - the
-- difference between "the model said this" and "a human approved it" matters
-- when the output is later used to write in someone's name.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. voice_cards - how the client sounds. One per client.
-- ---------------------------------------------------------------------------
create table voice_cards (
  client_id          uuid primary key references clients(id) on delete cascade,

  -- 200-300 words of prose. Deliberately not a set of columns: see CLAUDE.md.
  sketch             text not null,

  -- Sentence shapes and formats first, vocabulary last.
  banned_structures  jsonb not null default '[]'::jsonb,

  -- Chosen from source_documents where type = 'past_post'. Never reference_post.
  gold_set_ids       uuid[] not null default '{}',

  -- The only two mechanical values, stored apart because generation validates
  -- against them rather than reading them from the prose.
  post_length_pref   text,
  emoji_policy       text,

  generated_at       timestamptz not null default now(),
  edited_at          timestamptz,
  created_at         timestamptz not null default now()
);

alter table voice_cards enable row level security;

create policy "operator manages own client voice cards"
  on voice_cards for all
  using    ( operator_owns_client(client_id) )
  with check ( operator_owns_client(client_id) );

create policy "client user reads own voice card"
  on voice_cards for select
  using (
    exists (select 1 from client_users cu
            where cu.client_id = voice_cards.client_id and cu.id = auth.uid())
  );

-- ---------------------------------------------------------------------------
-- 2. blueprints - what the client stands for. One per client.
-- ---------------------------------------------------------------------------
create table blueprints (
  client_id      uuid primary key references clients(id) on delete cascade,
  positioning    text not null,
  audience       text not null,
  point_of_view  jsonb not null default '[]'::jsonb,
  generated_at   timestamptz not null default now(),
  edited_at      timestamptz,
  created_at     timestamptz not null default now()
);

alter table blueprints enable row level security;

create policy "operator manages own client blueprints"
  on blueprints for all
  using    ( operator_owns_client(client_id) )
  with check ( operator_owns_client(client_id) );

create policy "client user reads own blueprint"
  on blueprints for select
  using (
    exists (select 1 from client_users cu
            where cu.client_id = blueprints.client_id and cu.id = auth.uid())
  );

-- ---------------------------------------------------------------------------
-- 3. pov_items - the Knowledge Vault. Many per client.
--
-- Phase 3 builds the store and the screen. Phase 4 fills it from interview
-- transcripts. source_id is nullable because an operator can add one by hand
-- before any transcript exists.
-- ---------------------------------------------------------------------------
create table pov_items (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references clients(id) on delete cascade,
  source_id   uuid references source_documents(id) on delete set null,

  content     text not null,
  category    text,

  -- The exact words this came from. What makes a post traceable back to
  -- something the client actually said, rather than something inferred.
  quote       text,

  created_at  timestamptz not null default now()
);

create index pov_items_client_idx on pov_items(client_id, created_at desc);

alter table pov_items enable row level security;

create policy "operator manages own client pov items"
  on pov_items for all
  using    ( operator_owns_client(client_id) )
  with check ( operator_owns_client(client_id) );

create policy "client user reads own pov items"
  on pov_items for select
  using (
    exists (select 1 from client_users cu
            where cu.client_id = pov_items.client_id and cu.id = auth.uid())
  );

-- ---------------------------------------------------------------------------
-- 4. pillars - what the client talks about. Three to five per client.
-- ---------------------------------------------------------------------------
create table pillars (
  id            uuid primary key default gen_random_uuid(),
  client_id     uuid not null references clients(id) on delete cascade,

  name          text not null,
  description   text not null,

  -- Reach | Resonance | Revenue. A column on pillars, not a table of its own,
  -- and it repeats across pillars.
  r3_objective  text not null check (r3_objective in ('Reach', 'Resonance', 'Revenue')),

  -- The quote that justifies this pillar existing. Not optional by intent -
  -- see the note under section 7.
  evidence      text not null,

  sort_order    integer not null default 0,
  created_at    timestamptz not null default now()
);

create index pillars_client_idx on pillars(client_id, sort_order);

alter table pillars enable row level security;

create policy "operator manages own client pillars"
  on pillars for all
  using    ( operator_owns_client(client_id) )
  with check ( operator_owns_client(client_id) );

create policy "client user reads own pillars"
  on pillars for select
  using (
    exists (select 1 from client_users cu
            where cu.client_id = pillars.client_id and cu.id = auth.uid())
  );
