# Renegade — Phase 4 Build Guide

The content engine. Phase 3 built the Brand Brain from a form; Phase 4 fills it from the
interview and then writes with it.

Three features, in this order: **14** transcript upload and automatic processing · **10**
insight extraction into the Knowledge Vault · **11** the post writer with hook generation.

**Read `docs/PHASE-3-BUILD.md` first if you have not.** This guide assumes a client has a Voice
Card, a Blueprint and pillars, all edited by the operator. It reads every one of them.

| Part               | What it is                                    | Where it lives            |
| ------------------ | --------------------------------------------- | ------------------------- |
| Migration `0006`   | transcripts, posts, post_drafts, post_sources | `supabase/migrations/`    |
| `match_past_posts` | The one similarity query in FYP-1             | `supabase/migrations/`    |
| Transcript ingest  | `.vtt` / `.txt` / `.docx` in, clean text out  | `lib/transcripts/`        |
| Insight extraction | Transcript → vault items, each with a quote   | `lib/vault/extract.ts`    |
| Post writer        | Two drafts in parallel, operator picks one    | `lib/posts/write.ts`      |
| Hooks              | 3–5 alternative opening lines                 | `lib/posts/hooks.ts`      |
| Screens            | Interview, draft comparison, post editor      | `app/(app)/c/[clientId]/` |

---

## 0. Before you write any code

### You need one real transcript

Not a sample. Not one you wrote to look like a transcript. **Record an actual interview and
use that file.**

The reason is the same as Phase 3's: you cannot judge whether extraction worked on material
you invented, because invented material already contains the insights you were going to
extract. A real transcript has forty minutes of throat-clearing, a question that went nowhere,
two anecdotes told badly, and one number that matters. Finding the number is the feature.

If you have no client interview yet, interview a teammate about their own work for thirty
minutes. It only has to be real speech, not a real client.

Export the transcript from whatever the call ran on. **We never transcribe audio ourselves** —
that is written into the scope and the jury heard it.

### Five decisions already taken

**Transcripts do not go in `source_documents`.** They get their own table.

This looks like extra work and is the opposite. `CLAUDE.md`'s transcript rule — _transcript =
substance, past posts = style, never mix them_ — is currently a sentence in a document. Put a
transcript into `source_documents` and that sentence is the only thing standing between spoken
rambling and the gold set, the embeddings and the retrieval query. Put it in `transcripts` and
the rule is enforced by the schema: the gold set query cannot see it, `embedSourceDocument`
cannot be pointed at it, and `match_past_posts` cannot return it. Nobody can break it by
forgetting.

**Every vault item carries the quote it came from, or it is not saved.** An insight without the
words the client used is an insight the model inferred, and `post_sources` exists so that every
published post traces back to something that was actually said. An unquoted item breaks that
chain one step before anyone notices.

**Two drafts, in parallel, and we record which one the operator kept.** `CLAUDE.md` routes post
drafting to both providers and says to log the selection, because that log is a measured result
for the final report — not a feature. It needs somewhere to live, hence `post_drafts`.

**The client never sees the draft that was not chosen.** Rule 9: a client sees only posts at
`review` or later. `post_drafts` has no client policy at all. The rejected draft is editorial
workings, and showing it invites the client to ask for it.

**Retrieval is still only in the post writer.** Gold set always, plus two to three
topic-matched past posts by similarity. Everything else in this phase is a lookup by id. If you
find yourself adding a second similarity search, stop and re-read `CLAUDE.md` — that is a scope
question, not an implementation one.

### One thing already decided in Phase 2, so you do not re-decide it

`CLAUDE.md`'s data model lists an `embeddings` table. There is no such table: migration 0003
put the vector on `source_documents` as a column, because every embedding in FYP-1 belongs to
exactly one past post and a join table for a 1:1 relationship buys nothing. **Do not add the
table.** The data model line is the one that is stale, and that is worth saying out loud in the
report rather than quietly diverging.

---

## 0.1 Who builds what

Four people. The split follows what each has actually been building since Phase 1 rather than
being drawn fresh. Swap it if you want to — but swap it deliberately, because section 2 and
section 5 are the two that everything else waits on.

| Who                      | Role in the team                                                                                                                                                                                                                  | Sections            | Depends on |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | ---------- |
| **Ammar Ahmed** — Lead   | Database, `lib/`, prompts, the AI provider layer. Owns every migration and all three prompt files, because prompt changes are the project's intellectual property and need one reviewer.                                          | 2, 4.1–4.2, 5, 6, 7 | nothing    |
| **Syed Sufiyan Jawaid**  | Route handlers and the server side of forms and uploads. Built `/apply`, the applications queue, the onboarding questionnaire and the file-upload routes in Phase 2 — the ingest route is the same shape with a different parser. | 1, 3.2              | section 2  |
| **Muhammad Asad Khalid** | Front end. Built the workspace shell, the client screens and the onboarding flow. Owns every screen in this phase: the interview page, the draft comparison, the post editor.                                                     | 8                   | 3 and 6    |
| **Asad Imran**           | The `.vtt` parser, the three vault filters, and the isolation test suite. All three are self-contained, all three are verifiable without a screen, and none of them waits on the model call.                                      | 3.1, 4.3, 2-T       | section 2  |

> **§2-T is the isolation test suite** called for in the box at the end of section 2: operator
> B against all four new tables, plus the `draft` vs `review` assertion for a client user. It
> is listed as its own deliverable with an owner because in Phases 1 and 2 the tests were
> whatever the lead had time for at the end, and the Phase 2 set ended up being written five
> weeks late. It is also the most self-contained piece of work in the phase — it needs the
> migration and nothing else.

**Build order, and why it is not negotiable.**

1. **Section 2 (Ammar)** — four tables and the retrieval function. Nothing else compiles
   without the generated types. Merge this before anyone starts.
2. **§3.1 the parser (Imran)** and **§2-T the isolation tests (Imran)** start the moment the
   migration is merged. Neither needs anything else to exist, which is why they are first:
   the parser is what §3.2 imports and the tests are what says the migration was right.
3. **§3.2 the ingest route (Sufiyan)** and **§4.1–4.2 the extraction prompt (Ammar)** run in
   parallel. Section 4 needs a transcript to test against, so Sufiyan should merge the route
   first even if nothing renders it yet — Ammar can seed a row by hand, but not for long.
4. **§4.3 the three vault filters (Imran)** lands on top of 4.1. Written against a fixed
   transcript and a recorded model response, so it is testable without burning a model call
   on every run.
5. **Section 5 (Ammar)** — retrieval. Independent of everything above; do it while waiting.
6. **Sections 6 and 7 (Ammar)** — the writer and hooks. Need 4 and 5 merged.
7. **Section 8 (Khalid)** — the screens. Needs 3 and 6, and can be built against seeded rows
   before 6 lands. Agree the shape of what the server actions return _before_ starting, not
   after.

```bash
git checkout main && git pull && git checkout -b feature/your-bit
```

**One shared rule for all three of you.** The Voice Card, Blueprint and pillars are inputs here
and nothing in this phase writes to them. If a bug in this phase looks like it needs a change
to a Phase 3 table, it is almost certainly a prompt problem instead. Raise it before you
migrate.

---

## 1. What Phase 4 needs

**Imran.**

Nothing new. `.vtt` is a line-based text format and we parse it in about forty lines; a
dependency for that is a dependency to justify in a viva for no benefit. `.docx` and `.txt`
already work through `lib/posts/extract-text.ts`.

```bash
npm ls   # confirm nothing was added by accident
```

> **Ask before adding anything.** If you reach for a transcript library, say what it does that
> section 3.1 does not, and record the answer in `DECISIONS.md` either way.

---

## 2. Migration 0006 — the content tables

**Ammar. Everything waits on this.**

Create `supabase/migrations/0006_content_engine.sql`:

```sql
-- ===========================================================================
-- Phase 4: the content engine.
--
-- Four tables and one function.
--
-- transcripts is deliberately NOT part of source_documents. The rule that
-- transcripts are mined for substance and never used as a style example is
-- enforced here, by the schema, rather than by everyone remembering it.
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
-- 2. posts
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
-- 3. post_drafts - both models' attempts, and which one was kept.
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
-- 4. post_sources - what each post was built from.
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

alter table post_sources enable row level security;

create policy "operator manages own client post sources"
  on post_sources for all
  using    ( operator_owns_client(client_id) )
  with check ( operator_owns_client(client_id) );

-- ---------------------------------------------------------------------------
-- 5. The retrieval index and function.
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
```

### Push and verify

```bash
npx supabase db push
npx supabase gen types typescript --linked > types/database.ts
```

Then prove the policies exist rather than assuming:

```bash
npx supabase db query --linked "select tablename, rowsecurity from pg_tables where tablename in ('transcripts','posts','post_drafts','post_sources');"
npx supabase db query --linked "select tablename, count(*) from pg_policies where tablename in ('transcripts','posts','post_drafts','post_sources') group by tablename;"
```

`rowsecurity` must be `t` on all four. `posts` must have **two** policies; the other three have
**one** each, and that asymmetry is deliberate — re-read section 0 if it looks like a mistake.

> **Add the isolation tests in the same pull request.** Phase 2 §11's fourth test is the
> pattern: operator B cannot read, write, insert into or delete from each new table. `posts`
> needs one more — a `client_user` of client A can read a post at `review` and **cannot** read
> the same post at `draft`. That assertion is rule 9 made executable, and it is the one that
> will regress quietly when Phase 5 starts changing statuses.

---

## 3. Transcript ingest — feature 14

**§3.1 Imran · §3.2 Sufiyan.**

Zoom, Meet and Teams all produce a transcript file. We accept the file. We do not transcribe
audio, we do not integrate with a vendor in FYP-1, and the proposal names no vendor — say
"meeting integration" if asked.

### 3.1 Parsing `.vtt`

**Imran.** Create `lib/transcripts/parse.ts`.

This is the piece with the clearest pass/fail in the phase: a file goes in, clean speech
comes out, and a unit test over a saved `.vtt` fixture says whether it worked. Write the
fixture first and commit it — `tests/fixtures/sample.vtt` — so the test does not depend on
anyone's real interview.

A WebVTT file looks like this:

```
WEBVTT

1
00:00:04.120 --> 00:00:07.880
<v Ammar>So tell me how the first client actually found you.

2
00:00:07.880 --> 00:00:12.300
<v Sufiyan>Honestly? They found a comment I left on
someone else's post.
```

Four things have to go, and one has to be kept:

- the `WEBVTT` header, the cue numbers, the timestamp lines, and the blank-line separators —
  **go**
- the speaker tag — **kept**, and turned into a `Speaker:` prefix

Speakers matter more than they look. The extraction prompt has to tell what the _client_ said
from what the _operator_ said, and an insight attributed to the interviewer is worse than a
missed one: it lands in the vault as something the client believes, and from there into a post
published in their name.

```typescript
/**
 * WebVTT to plain speech.
 *
 * Consecutive cues from the same speaker are merged. A sentence split across
 * two cues at a four-second boundary is one sentence, and leaving it as two
 * makes the model treat it as two thoughts.
 */
export function parseVtt(raw: string): string {
  // Implementation notes, not a spec to copy blindly:
  //   - normalise \r\n first, or every rule below is off by one character
  //   - a timestamp line contains ' --> '; that is the only reliable marker
  //   - a cue number is a line of digits immediately before a timestamp line
  //   - the speaker is <v Name> at the start of a cue's first text line
  //   - strip remaining angle-bracket tags (<i>, <c.colour>) but keep the text
}
```

`.txt` and `.docx` go through the existing `extractText` in `lib/posts/extract-text.ts`
unchanged. Detect the format from the extension and branch once.

### 3.2 The upload route

**Sufiyan.** `app/api/clients/[clientId]/transcripts/route.ts`, on the operator's own session — the same
shape as the documents route, with three differences:

1. It accepts `.vtt`, `.txt` and `.docx`. Not `.pdf` — nothing emits a PDF transcript, and
   accepting one means accepting a PDF of something else.
2. It writes to `transcripts`, not `source_documents`.
3. It runs extraction after responding, through `after()` from `next/server` — the same pattern
   as fit scoring in `/api/apply`, for the same reason. A forty-minute transcript is a slow
   model call and the operator should not watch a spinner for it.

```typescript
// The upload succeeded. Extraction is a separate outcome, and the row says so.
after(async () => {
  try {
    await extractInsights(transcript.id)
  } catch (e) {
    console.error('[transcripts] extraction failed for', transcript.id, e)
    // processed_at stays null. The screen offers "Process again".
  }
})
```

**Do not mark `processed_at` before extraction succeeds.** Rule 5: a failed AI call leaves no
partial record. A transcript that is stored but unprocessed is a correct state with a button
next to it; a transcript marked processed with no vault items is a lie the operator finds out
about three days later.

**Size.** A sixty-minute interview is roughly 10,000 words — about 60 KB. The 4 MB limit in
`store-document.ts` is nowhere near it, so reuse that number rather than inventing a new one.

### 3.3 Verify section 3

```bash
npx supabase db query --linked "select filename, source_format, length(content), processed_at from transcripts order by created_at desc limit 3;"
```

Read the `content` of a `.vtt` upload by eye. No timestamps, no cue numbers, speakers intact.
If the speakers are gone, stop here — section 4 cannot recover them.

---

## 4. Insight extraction — feature 10

**§4.1–4.2 Ammar · §4.3 Imran.**

### 4.1 Write the prompt

`prompts/insight-extraction.md` is a stub with its contract already fixed:

```
Inputs:  {{TRANSCRIPT}}
Returns: { items: [{ text, type, quote, speaker }] }
```

What the body has to get right:

- **Substance only.** Stories, numbers, opinions, beliefs, objections they have heard, things
  they changed their mind about. Not how they talk.
- **`quote` is mandatory and verbatim.** Not tidied, not de-ummed. If the model cannot produce
  the words, it must drop the item rather than invent a quote. Say that in the prompt, and
  enforce it in code anyway — section 4.3.
- **`speaker` is who said it.** Items attributed to the operator are discarded.
- **Examples beat rules.** When the output is wrong, add a better example before adding another
  instruction. That is in `CLAUDE.md` and it is the fastest way through this prompt
  specifically, because "what counts as an insight" is far easier to show than to define.

### 4.2 The token budget, and chunking

This is the one place in the project where the input is genuinely large, and Phase 3 already
hit the failure it causes.

**Reasoning tokens count toward `maxTokens` on both providers.** A high-effort call with a
4,000-token budget can spend the entire budget thinking and return an empty body — which is
exactly what happened to the interview brief, and it surfaced as `openai returned invalid
JSON:` with nothing after the colon. `generateStructured` now reports truncation properly; read
the error rather than guessing.

A 10,000-word transcript is ~13,000 input tokens and should yield 30–60 vault items. Budget
**16,000 output tokens** and expect to raise it.

**Chunk anything over roughly 8,000 words**, by speaker turn and never mid-turn, with two turns
of overlap. Then de-duplicate on `quote`, because the overlap exists specifically to stop an
insight being lost at a boundary and will therefore produce the same item twice.

### 4.3 Writing to the vault

**Imran.** Record one real model response to a fixture file and write these filters against
it. They are pure functions over a response and a transcript, so they should not cost a model
call to test — and a filter you can only exercise by running the whole pipeline is one nobody
runs.

```typescript
// Three filters before anything is saved. Each one exists because of a
// specific way this goes wrong, and none of them is defensive programming:
//
//   1. no quote        -> the model inferred it. Drop it. post_sources is the
//                         traceability claim, and an unquoted item breaks the
//                         chain one step before anyone looks.
//   2. wrong speaker   -> the operator's own words. Dropping these is the
//                         difference between "the client believes X" and "the
//                         interviewer suggested X and got a yes".
//   3. quote not found -> the model tidied it. A quote that cannot be found
//                         with ctrl-F is not a quote.
```

Filter 3 needs tolerance: collapse whitespace and casefold on both sides before comparing, or
every quote fails on a line break. If a quote still does not match, drop the item **and count
it** — a run where fifteen of forty items failed this check is a prompt problem, and you want
the number rather than a silent shortfall.

Write all surviving items in one insert, then set `processed_at` and `item_count`.

> **One schema mismatch you will hit, so decide it in the pull request and not at 2am.**
> `pov_items.source_id` references `source_documents(id)` — and a transcript deliberately is
> not one. Two options: add a nullable `transcript_id` to `pov_items` in migration 0006, or
> make `source_id` nullable and carry provenance through `quote` alone. **Prefer the first.**
> `post_sources` traces a post back to a vault item, and something has to trace the vault item
> back to the interview it came from, or the chain has a gap exactly where the jury will push
> on it.

### 4.4 Verify section 4

```bash
npx supabase db query --linked "select count(*) filter (where quote is null) as unquoted, count(*) as total from pov_items where client_id = '<your-client>';"
```

`unquoted` must be `0`. Then open three items at random, find each quote in the transcript by
eye, and check it is there word for word. **That check is the feature.** Everything else in
this section is plumbing.

---

## 5. Retrieval

**Ammar.** Independent of sections 3 and 4 — build it while waiting.

Create `lib/posts/retrieve.ts`.

```typescript
/**
 * The gold set, always, plus 2-3 past posts matched to the topic.
 *
 * The gold set is NOT retrieved by similarity. It is the operator's deliberate
 * choice of the most characteristic posts, read straight from
 * voice_cards.gold_set_ids, and similarity would quietly replace a human
 * judgement with a cosine distance.
 *
 * The similar posts are the topical half: writing about pricing works better
 * with the last thing they wrote about pricing in front of the model.
 */
export async function retrieveStyleExamples(clientId: string, topic: string) {
  // 1. gold set: select by id, in the operator's saved order
  // 2. embed(topic) through lib/embeddings/embed.ts - same model, 1536 dims
  // 3. rpc('match_past_posts', { p_client_id, p_embedding, p_limit: 3 })
  // 4. drop anything already in the gold set, then take the top 2-3
}
```

Step 4 matters. The gold set is the client's most characteristic writing, so it is also the
most likely thing to come back from a similarity search — without the de-duplication you send
the same post twice and crowd out the topical match you were retrieving for.

**If `match_past_posts` returns nothing**, that is cold start, not a bug: fewer than five of
their own posts means nothing was embedded. The writer must still run, on the gold set alone,
and the UI must say the system is doing voice _direction_. Do not fail the call.

---

## 6. The post writer — feature 11

**Ammar.** Needs 4 and 5 merged.

### 6.1 Write the prompt

`prompts/post-writer.md`, contract already fixed:

```
Inputs:  {{VOICE_CARD}}, {{GOLD_SET}}, {{SIMILAR_POSTS}}, {{POV_ITEMS}}, {{PILLAR}}
Returns: { content: string }
```

**The two halves must stay labelled and separate in the prompt.** Style comes from
`{{GOLD_SET}}` and `{{SIMILAR_POSTS}}`. Substance comes from `{{POV_ITEMS}}`. A prompt that
merges them into one "here is some context" block produces posts that borrow phrasing from the
vault and facts from the gold set — both halves wrong at once, and very hard to see.

**Banned structures are hard rules**, not preferences, and they are shapes rather than words: a
model routes around a banned word trivially and cannot route around "no _Not X, but Y_ in any
form".

**Length: 80–350 words.** That is the real band the operator writes in, and the Voice Card's
stored length preference sits inside it. Validate the output against it in code and regenerate
once if it falls outside — a 600-word post is not a style disagreement, it is a different
format.

### 6.2 Two models, in parallel

```typescript
// Both providers, concurrently. CLAUDE.md routes drafting to both and the
// operator picks - and allSettled() rather than all(), because one provider
// being out of credit must leave the operator with one draft rather than
// none. That is not hypothetical: the Anthropic account ran dry mid-Phase-2
// and fit scoring moved to OpenAI.
const results = await Promise.allSettled([
  generateStructured('claude', { system, prompt, effort: 'high', maxTokens: 4000 }, PostDraft),
  generateStructured('openai', { system, prompt, effort: 'high', maxTokens: 4000 }, PostDraft),
])
```

If both fail, write nothing and surface both errors. Rule 5.

If one fails, save the one that worked, show it, and **say which provider is missing** — an
operator comparing one draft against an empty panel will assume the feature is broken.

### 6.3 Saving, and traceability

One `posts` row at `draft`, two `post_drafts` rows, and a `post_sources` row for every vault
item the post was built from. `chosen` stays `false` on both drafts until the operator picks;
the chosen draft's `content` is then copied onto `posts.content` so the rest of the product
reads one field.

**Write `post_sources` from the vault items you actually put in the prompt**, not from what the
model claims it used. The model does not know which items it leaned on and will happily tell
you anyway. The prompt input is the fact.

---

## 7. Hooks

**Ammar.** Small, and after the writer works.

`prompts/hooks.md`: 3–5 alternative opening lines for a finished post, generated from the post
and the Voice Card. The banned hook clichés already live in the Voice Card's banned structures
and apply here in full — no separate list.

The hook is the one thing the client is allowed to edit in Phase 5, which is why it is
generated as a set of options rather than baked into the post: the operator picks one, the
client may adjust the wording, and neither action should require regenerating anything.

---

## 8. The screens

**Khalid.** Three of them. Use `PageHeader`, `EmptyState`, `ErrorPanel`, `SectionCard` and
`StatusPill` — all five exist and the type scale is fixed, so no screen in this phase should
introduce a new size or a new panel style. Add the new routes to `ClientNav` in
`components/workspace/client-nav.tsx`.

### 8.1 Interview — `/c/[clientId]/interview`

The transcript list, the upload control, and the processing state for each one.

Reuse `DocumentUpload`. Three states per transcript, all three distinguishable at a glance,
because the middle one is the one that needs the operator:

| State                 | Shows                                                |
| --------------------- | ---------------------------------------------------- |
| `processed_at` set    | item count, link to the vault                        |
| `processed_at` null   | "Not processed" and a **Process again** button       |
| uploaded a moment ago | a skeleton, not a spinner — `CLAUDE.md` UI standards |

Empty state: what a transcript is, which formats are accepted, and that we never record the
call ourselves.

### 8.2 Draft comparison — `/c/[clientId]/posts/[postId]`

Two drafts side by side, **unlabelled by provider until after the choice is made**.

This is a deliberate design decision and belongs in `DECISIONS.md`: the selection log is a
result in the final report, and an operator who can see which model wrote which draft is partly
choosing a brand rather than a draft. Reveal the providers once the choice is recorded. Below
`md` they stack — label them A and B, never "left" and "right".

Each draft needs its word count against the 80–350 band, and a shared panel underneath: the
pillar, and the vault items the post was built from with their quotes. That panel is the
traceability claim made visible, and it is what you demo.

### 8.3 Post editor

The chosen draft, editable, with the hook options as a pick-list and the current status. Status
changes beyond `draft` are Phase 5 — show the status, do not build the transitions.

---

## 9. End-to-end check

By hand, with the real transcript, before calling Phase 4 done.

1. Upload the `.vtt`. Read the stored `content`: no timestamps, no cue numbers, speakers
   intact.
2. Confirm extraction ran. Open three vault items and **find each quote in the transcript by
   eye.** Word for word.
3. Confirm no vault item is attributed to the operator. Any that are mean filter 2 is wrong,
   and they are the ones that would put your words in the client's mouth.
4. Generate a post from a pillar. Two drafts arrive.
5. Check the word count sits in 80–350.
6. Check the drafts are unlabelled, pick one, and confirm `post_drafts.chosen` moved:
   ```bash
   npx supabase db query --linked "select provider, model, chosen, length(content) from post_drafts where post_id = '<id>';"
   ```
7. Open `post_sources` for that post and confirm every row is a vault item that really was in
   the prompt — **and that you can read the quote behind each one.**
8. Unset one provider's API key and generate again. One draft arrives, and the screen says
   which provider is missing.
9. Sign in as the second operator. No transcripts, no posts, no drafts.
10. Sign in as a `client_user`. The post at `draft` is invisible. Move it to `review` by hand
    and confirm it appears.

Steps 2, 7 and 10 are the ones that matter. Everything else is craft; those three are
correctness, and 7 is the claim the whole product rests on.

---

## 10. Done when

- [ ] Migration 0006 pushed, `types/database.ts` regenerated
- [ ] All four new tables have RLS on, with the policy counts from section 2
- [ ] Isolation tests for all four tables merged, including the `draft` vs `review` assertion
- [ ] The three vault filters have tests over a recorded model response, not a live call
- [ ] A real `.vtt` parses to clean text with speakers intact, with a committed fixture and
      a unit test over it
- [ ] A failed extraction leaves `processed_at` null and a working retry on screen
- [ ] **Every** vault item has a verbatim quote — verified by query, not by reading code
- [ ] No vault item is attributed to the operator
- [ ] The post writer produces two drafts, and survives one provider failing
- [ ] Every post has `post_sources` rows traceable to real quotes
- [ ] Posts stay invisible to the client until `review`
- [ ] Cold start still produces a post, and the UI says it is voice direction
- [ ] Decisions recorded in `DECISIONS.md` — at minimum: the transcripts table, `post_drafts`,
      the `pov_items.source_id` resolution from 4.3, and the unlabelled drafts

---

## 11. Troubleshooting

| What you see                                | What is wrong                                                                                                |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Extraction returns empty JSON               | Reasoning tokens ate the budget. Raise `maxTokens` — §4.2. `generateStructured` reports truncation; read it. |
| Vault items have no quotes                  | The prompt is summarising. Filter 3 should be catching these — check it runs before the insert.              |
| Quotes are nearly right but not findable    | The model is tidying. Add an example of a messy quote kept verbatim; do not loosen filter 3.                 |
| Vault full of things the interviewer said   | Filter 2 is missing, or the speaker tags were lost in parsing. Check §3.3 first.                             |
| Posts read like the admired creator         | A reference post reached the writer. Check `match_past_posts`' type filter and the gold set.                 |
| Posts are 600 words                         | No length validation. §6.1 — 80–350, validate and regenerate once.                                           |
| `expected 1536 dimensions, not N`           | The embedding model changed. The dimension is a contract with the column, not a setting on either.           |
| `match_past_posts` returns nothing          | Cold start, or nothing is embedded yet. Not a bug — the writer must still run on the gold set.               |
| Similarity returns another operator's posts | The function was made `security definer`. It must be invoker — §2.                                           |
| `post_sources` is empty                     | Written from the model's claim instead of the prompt input. §6.3.                                            |
| A client can see a draft                    | The `posts` select policy lost its status check. Rule 9.                                                     |
| `credit balance is too low`                 | One provider is dry. `allSettled` should mean one draft, not zero — §6.2.                                    |

---

## 12. What Phase 5 starts with

Phase 5 is the approval workflow — feature 12. Token review links **and** in-app review for
logged-in clients. The client can do exactly three things: edit the hook, leave feedback,
approve. **No regenerate button**, for the two reasons in `CLAUDE.md`, and give both if asked.

It needs `posts.review_token`, which migration 0006 creates and nothing in this phase fills in.
That is deliberate: a token is a capability URL and it should be minted when the post is sent
for review, not when it is drafted.

Phase 6 is voice-match scoring — feature 13. It reads `post_drafts`, and five of its six
dimensions are computed in code rather than by a model. The selection log you are writing in
this phase is what the report compares those scores against.
