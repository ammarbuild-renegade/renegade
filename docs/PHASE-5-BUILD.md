# Phase 5 — the approval workflow and the client's own workspace

Features **12** (approval workflow) and **2** (client login + content library).

These are the last two unbuilt features in the approved fourteen, and they are one phase
rather than two because they are the same wall from either side. Feature 12 is specified as
"token review links **and** in-app review for logged-in clients" — the in-app half _is_
feature 2. Building 12 alone would mean writing the token path, then writing the whole thing
again behind a login.

---

## 0. Before you write any code

Read `CLAUDE.md`'s **Approval rules** section in full. It is short, and two things in it are
decisions you will be asked to defend rather than preferences you can adjust:

- The client can do exactly three things: **edit the hook, leave feedback, approve.**
- **There is no regenerate button for clients**, for two reasons — unbounded API spend on an
  account we control but do not meter per client, and editorial control, because an operator
  who is not the gatekeeper watches the voice drift. Give both reasons if asked.

Then read **section 12 of `docs/PHASE-4-BUILD.md`**, which is one paragraph and contains the
only design decision already made for this phase:

> `posts.review_token` … is deliberately [not filled in]: a token is a capability URL and it
> should be minted when the post is sent for review, not when it is drafted.

That is the whole security model of the token path in one sentence. A token that exists from
the moment a draft is written is a link to unfinished work that nobody meant to share.

### What already exists, so you do not rebuild it

| Thing                                       | Where                          | State                                                                                                                   |
| ------------------------------------------- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| `posts.status`                              | migration 0006                 | all six values, `check` constrained, defaults to `draft`                                                                |
| `posts.review_token`                        | migration 0006                 | `text unique`, **never written to**                                                                                     |
| `posts.hook`, `posts.edited_at`             | migration 0006                 | present, hook is set by `pickHook`                                                                                      |
| `client_users`                              | migration 0002                 | one login per client, RLS on, read-only by policy                                                                       |
| "client reads own posts from review onward" | migration 0006                 | **already written and tested** — a client sees `review`, `approved`, `scheduled`, `published` and never `draft` or `qa` |
| `voice_scores` client policy                | migration 0007                 | same gate, so a score follows its post                                                                                  |
| The post editor                             | `/c/[clientId]/posts/[postId]` | operator side, shows status, **does not change it**                                                                     |

The isolation half of feature 2 is therefore **already done and proven**. `tests/rls-phase4.test.ts`
asserts a client user sees a `review` post and not a `draft` one. What is missing is the
screens, not the security.

### What does not exist and must be built

- **No `feedback` table.** `CLAUDE.md`'s data model lists `feedback post_id` and no migration
  creates it. That is section 1.
- **Nothing mints a token.** Section 2.
- **Nothing changes a status.** `savePostContent` refuses to edit anything past `draft`, which
  is correct, but nothing moves a post to `qa` or `review` in the first place.
- **No client-facing screen of any kind**, logged in or by token.

---

## 0.1 Who builds what

Same four people, same split as Phase 4 — database and `lib/` with the lead, routes and
server-side forms with Sufiyan, screens with Khalid, self-contained verifiable pieces with
Imran. Swap it deliberately if you swap it, because **section 1 is what everything waits on**
and section 3 is the only piece with no authentication in front of it.

| Who                      | Sections | Depends on       |
| ------------------------ | -------- | ---------------- |
| **Ammar Ahmed** — Lead   | 1, 2     | nothing          |
| **Syed Sufiyan Jawaid**  | 3, 4     | section 1        |
| **Muhammad Asad Khalid** | 6, 7     | sections 2 and 4 |
| **Asad Imran**           | 5, 1-T   | section 1        |

> **§1-T is the isolation test suite** for this phase: a client user against `feedback` and
> against a post at every status, plus the token path — which is the one that matters, because
> a capability URL with no row-level check behind it is a link to someone else's workspace.
> It needs the migration and nothing else, which is why it starts first and is listed with an
> owner rather than left to whoever has time.

**Build order.**

1. **Section 1 (Ammar)** — migration 0009. Nothing compiles without the generated types. Merge
   before anyone else starts.
2. **§1-T (Imran)** and **§2 (Ammar)** start the moment it merges. Neither waits on the other.
3. **§3 the token route (Sufiyan)** — the public review page's server side. It is the one
   thing in this phase an unauthenticated stranger can reach, so it lands early and gets
   reviewed carefully.
4. **§4 the three client actions (Sufiyan)** — shared by both the token path and the in-app
   path, which is the point of building them together.
5. **§5 the operator's transitions (Imran)** — moving a post to `qa` and `review`. Small, and
   self-contained once section 2 exists.
6. **§6 and §7 (Khalid)** — the client's screens. Agree the shape of what the section 4
   actions return **before** starting.

---

## 1. Migration 0009 — feedback, and what a review needs

One new table and three columns.

```sql
create table feedback (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references clients(id) on delete cascade,
  post_id     uuid not null references posts(id) on delete cascade,
  body        text not null check (length(btrim(body)) > 0),
  -- Who left it. Null means the token path: a reviewer with the link and no
  -- account. Not nullable in spirit - it is nullable because a token review
  -- is legitimate and has no user behind it.
  author_id   uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now()
);
```

`client_id` is there for rule 1 and because the policy gates on it directly rather than
joining through `posts` on every row.

On `posts`, add:

- `review_requested_at timestamptz` — when the operator sent it. The token is minted at the
  same moment, and this is how you tell a post that was never sent from one that was sent and
  is waiting.
- `approved_at timestamptz` — when the client approved. `status` already says _that_ it was
  approved; this says when, and the gap between the two is a number the report wants.
- `token_expires_at timestamptz` — see section 2.

RLS, mirroring the Phase 4 tables exactly:

- operator manages feedback for their own clients, via `operator_owns_client(client_id)`
- a client user reads **and inserts** feedback for their own client's posts, but only where
  the post has reached `review` — the same gate as the post itself. A client who cannot see a
  draft must not be able to comment on one.

> **Deliverable: §1-T, the isolation tests.** Operator B against `feedback`. A client user
> inserting feedback on a `review` post (allowed) and on a `draft` post (refused). And the
> token path: a post fetched by token returns exactly one row and nothing else in the
> workspace. Phase 4's suite is the model — `tests/rls-phase4.test.ts`.

---

## 2. Minting the token

A capability URL. Whoever holds it can read one post and act on it, with no account. That
means three rules, and they are not negotiable:

1. **Minted when the post is sent for review**, never at draft time. Set `review_token` and
   `review_requested_at` in the same update that sets `status = 'review'`.
2. **Unguessable.** `crypto.randomUUID()` is not enough on its own — use 32 bytes from
   `crypto.getRandomValues` encoded base64url. A token is a password that travels in a URL.
3. **It expires.** `token_expires_at`, 30 days out. A review link that works forever is a
   permanent public read on a client's content, and the client will forward it.

Put it in `lib/posts/review.ts`: `mintReviewToken(postId)` and `postByToken(token)`. One
module, so there is one place where "is this token still valid" is decided.

`postByToken` must check expiry **and** status. A token for a post that has gone back to
`draft` for a revision is a token that should stop working until it is sent again.

---

## 3. The token route — `/review/[token]`

The only unauthenticated page in the product. It is outside `(app)`, takes no `clientId`, and
must never read anything by client — only by token.

It needs the service-role client, because there is no signed-in user for RLS to key on. That
is the one legitimate use of `createAdminClient` here, and it means **the route handler is the
thing doing the authorising**: one lookup by token, one post, nothing else. Never widen that
query to accept a `clientId` or a `postId` parameter.

What the page shows: the post, its hook, and the three actions. What it must not show: the
pillar, the vault items, the drafts, the voice score, or anything else about the client. The
operator's screen shows provenance because the operator is the editor. The reviewer gets the
post.

Expired or unknown token → a plain page saying the link has expired and to ask for a new one.
Not a 404, which reads as "you typed it wrong".

---

## 4. The three client actions

Shared by both paths. Each takes either a token or a signed-in client user, and nothing else
may call them.

- **`editHook(postId, hook)`** — the one thing the client may change, because it is the
  highest-leverage and most subjective line and letting them adjust it costs nothing. Write to
  `posts.hook`, set `edited_at`.
- **`leaveFeedback(postId, body)`** — inserts into `feedback`. Does not change `status`. The
  operator decides what happens next; that is the whole point.
- **`approve(postId)`** — `status = 'approved'`, `approved_at = now()`. Only from `review`.
  Approving twice is not an error, it is a no-op.

**No regenerate.** Not hidden, not disabled — absent. If the client wants a different post
they leave feedback and the operator decides.

Each action must re-check the post is at `review` server-side. A reviewer who holds a token
and keeps the tab open while the operator pulls the post back must not be able to approve it.

---

## 5. The operator's transitions

`draft → qa → review`, and the loops back. On the post editor, which already shows the status
and already refuses to edit past `draft`.

- **Send to QA** — `draft → qa`.
- **Send for review** — `qa → review`, and this is the one that mints the token (section 2).
  Show the link afterwards with a copy button; Phase 5 does not mail it.
- **Back to draft** — from `qa` or `review`, for a revision. Clearing the token here is the
  safe choice and the one to take.

Guard every transition against the current status server-side. A stale tab is the normal case,
not the edge case.

---

## 6. The client's own workspace — feature 2

`/portal`, or `/c/[clientId]` behind a client login — decide which and write it down. The
client has exactly one client, so a switcher is wrong here.

A list of their posts at `review` or later, each linking to section 7. Nothing else: no
transcripts, no vault, no Voice Card, no Blueprint. Those are the operator's working
materials, and a client reading their own Voice Card changes how they answer the next
interview.

The RLS policy already enforces all of this. The screen should not re-filter by status in the
query — let the policy do it, and the screen stays correct when the policy changes.

## 7. The in-app review screen

The same three actions as the token page, for a client who is logged in. Share the components;
the only difference is how the caller is identified.

A client who is logged in **and** holds a token should see the same thing either way.

---

## 8. End-to-end check

By hand, before calling Phase 5 done.

1. Write a post. Confirm `review_token` is null and no link exists anywhere.
2. Send to QA, then for review. A token appears, `review_requested_at` is set.
3. Open the review URL **in a private window**. The post renders with no login.
4. Confirm the page shows no pillar, no vault items, no drafts.
5. Edit the hook from that page. The operator's screen shows the new hook.
6. Leave feedback. It appears for the operator and the status has **not** changed.
7. Approve. Status is `approved`, `approved_at` is set.
8. Change the token by one character. The page says the link has expired.
9. Set `token_expires_at` into the past by hand. The page says the link has expired.
10. Pull the post back to `draft`. The review URL stops working.
11. Sign in as a `client_user`. The same post is visible and a `draft` one is not.
12. Sign in as a **different** client's user. The first client's post is not reachable, by URL
    or by token.

Steps 3, 8, 9 and 12 are the ones that matter. The rest is craft; those four are whether a
capability URL is a capability or a hole.

---

## 9. Done when

- [ ] Migration 0009 pushed, `types/database.ts` regenerated
- [ ] `feedback` has RLS on, with the client-inserts-only-from-review policy
- [ ] §1-T merged, including the token path and the cross-client case
- [ ] A token is minted only on `qa → review`, and is 32 random bytes, not a UUID
- [ ] A token expires, and the expiry is enforced on read
- [ ] The review page shows the post and nothing else about the client
- [ ] All three actions re-check status server-side
- [ ] **No regenerate control exists anywhere a client can reach**
- [ ] A client user sees `review` and later, never `draft` — by policy, not by query
- [ ] Decisions recorded in `DECISIONS.md`: the token format and lifetime, what clearing the
      token on a revision does, and where the client's workspace lives

---

## 10. What Phase 6 starts with

Phase 6 is voice-match scoring — feature 13 — and **it is already built**, ahead of order:
migration 0007, `lib/scoring/voice.ts`, 32 tests. What it still needs is the sixth dimension,
which is the only one that asks a model anything, and a screen. The cross-model rule is
`scorerFor` in that module: the model that judges must never be the model that wrote.

The selection log this phase does not touch — `post_drafts.chosen` — is what the report
compares those scores against, so do not let a transition clear it.
