-- Phase 6 / Feature 13 - voice-match scoring and its evaluation method.
--
-- The jury asked how voice match is evaluated, and CLAUDE.md answers that it
-- must be "a rubric with deterministic components, not one opaque number".
-- This table stores the components, not just the composite, because a single
-- number cannot be defended in a viva and cannot be debugged either.
--
-- One row per scoring run, not one per post. A post is scored again after the
-- operator edits it, and the sequence of scores over a post's revisions is
-- itself a result for the report - so nothing here is unique on post_id.

create table voice_scores (
  id             uuid primary key default gen_random_uuid(),

  -- Rule 1. Every table carries client_id, even where post_id implies it:
  -- the RLS policy below gates on client_id directly rather than joining
  -- through posts on every row read.
  client_id      uuid not null references clients(id) on delete cascade,
  post_id        uuid not null references posts(id) on delete cascade,

  -- Which draft was scored, when a draft rather than the post body was the
  -- subject. Nulled rather than deleted if the draft row goes, because the
  -- score is still a valid measurement of text that existed.
  draft_id       uuid references post_drafts(id) on delete set null,

  -- The six dimensions, each { name, score, weight, method, evidence }.
  -- Stored whole rather than as six columns: the rubric will gain and lose
  -- dimensions as it is tuned, and a migration per tweak is how a rubric
  -- stops being tuned.
  dimensions     jsonb  not null,

  -- The weighted mean of the dimension scores, 0 to 1. Recorded rather than
  -- computed on read so a change to the weights does not silently rewrite
  -- every historical score.
  composite      numeric(4, 3) not null check (composite >= 0 and composite <= 1),

  -- The cross-model rule, from prompts/voice-score.md: the model that judges
  -- must never be the model that wrote. A model grading its own output is a
  -- weak check. Both are recorded so the rule can be audited after the fact
  -- rather than trusted.
  scored_by      text not null check (scored_by in ('claude', 'openai')),
  scoring_model  text not null,
  written_by     text check (written_by in ('claude', 'openai')),

  -- Cold start. Fewer than five of the client's own posts means no usable
  -- gold set, so four of the six dimensions have nothing to compare against.
  -- The score is recorded anyway - it is still evidence of what the system
  -- measured - but it is flagged, and the UI must say so rather than show a
  -- number that looks like voice matching when it is voice direction.
  cold_start     boolean not null default false,
  gold_set_size  integer not null default 0,

  created_at     timestamptz not null default now()
);

create index voice_scores_post_idx   on voice_scores (post_id, created_at desc);
create index voice_scores_client_idx on voice_scores (client_id);

-- Rule 2. RLS on every table, enforced by the database independently of the
-- application. Same helper and same shape as the Phase 4 tables.
alter table voice_scores enable row level security;

create policy "operator manages own client voice scores"
  on voice_scores for all
  using     ( operator_owns_client(client_id) )
  with check ( operator_owns_client(client_id) );

-- Rule 9. A client's own login is read-only, and sees a score only once the
-- post it belongs to has reached review - the same gate as the post itself.
-- Without this a client could read a score for a draft they cannot see.
create policy "client user reads own voice scores from review onward"
  on voice_scores for select
  using (
    exists (select 1 from posts p
            join client_users cu on cu.client_id = p.client_id
            where p.id = voice_scores.post_id
              and cu.id = auth.uid()
              and p.status in ('review', 'approved', 'scheduled', 'published'))
  );

comment on table voice_scores is
  'Feature 13. Per-dimension voice-match scores. The composite is stored, not derived, so reweighting does not rewrite history.';
