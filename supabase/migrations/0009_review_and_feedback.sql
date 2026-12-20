-- Phase 5, section 1. What a review needs: somewhere to put the client's
-- words, and three dates the status column cannot carry.
--
-- `posts.status` already holds all six values and `posts.review_token` already
-- exists, both from migration 0006, and neither has ever been written to. This
-- is what makes them usable.
--
-- Everything in this phase waits on this file. Nothing else compiles until the
-- generated types carry these columns, which is why it merges on its own.

-- ---------------------------------------------------------------------------
-- 1. feedback - what the client said about a post.
--
-- client_id is here for rule 1 (every table carries it) and so the policy can
-- gate on it directly instead of joining through posts on every row.
-- ---------------------------------------------------------------------------

create table feedback (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references clients(id) on delete cascade,
  post_id     uuid not null references posts(id) on delete cascade,
  body        text not null check (length(btrim(body)) > 0),

  -- Who left it. Null means the token path: a reviewer holding the link with
  -- no account. Nullable because a token review is legitimate and has no user
  -- behind it, not because the column is optional in spirit.
  author_id   uuid references auth.users(id) on delete set null,

  created_at  timestamptz not null default now()
);

create index feedback_post_idx on feedback (post_id, created_at desc);
create index feedback_client_idx on feedback (client_id);

-- ---------------------------------------------------------------------------
-- 2. The three dates.
-- ---------------------------------------------------------------------------

alter table posts
  -- When the operator sent it. The token is minted in the same update, and
  -- this is how you tell a post that was never sent from one that was sent and
  -- is still waiting.
  add column review_requested_at timestamptz,

  -- When the client approved. `status` already says *that* it was approved;
  -- this says when, and the gap between the two is a number the report wants.
  add column approved_at timestamptz,

  -- Section 2. A review link that works forever is a permanent public read on
  -- a client's content, and the client will forward it.
  add column token_expires_at timestamptz;

-- A token is looked up by itself, on a route with no session behind it. That
-- lookup happens before anything is known about the caller, so it must not be
-- a sequential scan over every post in the system.
create index posts_review_token_idx on posts (review_token) where review_token is not null;

-- ---------------------------------------------------------------------------
-- 3. RLS, mirroring the Phase 4 tables exactly.
-- ---------------------------------------------------------------------------

alter table feedback enable row level security;

create policy "operator manages feedback for own clients"
  on feedback for all
  using    ( operator_owns_client(client_id) )
  with check ( operator_owns_client(client_id) );

-- The same gate as the post itself, deliberately. A client who cannot see a
-- draft must not be able to comment on one - otherwise the comment is the
-- disclosure: it tells them a draft exists, and a reply to it quotes the text
-- back to them.
create policy "client user reads feedback on own posts from review onward"
  on feedback for select
  using (
    exists (
      select 1 from posts p
      join client_users cu on cu.client_id = p.client_id
      where p.id = feedback.post_id
        and p.status in ('review', 'approved', 'scheduled', 'published')
        and cu.id = auth.uid()
    )
  );

-- Insert is separate from select because the check runs on the row being
-- written rather than on rows being read, and because a client who may read a
-- post may not necessarily be the one who may write under it. Here they are
-- the same people, and saying so twice is cheaper than discovering later that
-- `for all` quietly granted delete.
create policy "client user adds feedback on own posts from review onward"
  on feedback for insert
  with check (
    exists (
      select 1 from posts p
      join client_users cu on cu.client_id = p.client_id
      where p.id = feedback.post_id
        and p.client_id = feedback.client_id
        and p.status in ('review', 'approved', 'scheduled', 'published')
        and cu.id = auth.uid()
    )
  );
