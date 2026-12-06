# Renegade — Phase 3 Build Guide

The Brand Brain. Everything Phase 2 collected becomes four things the rest of the product reads:
**who this person is**, **how they sound**, **what they know**, and **what they should talk
about**.

This is the first heavy AI phase. Four prompts, each with a screen the operator can edit on.

**Read `docs/PHASE-2-BUILD.md` first if you have not.** This guide assumes onboarding works and
a client can arrive with a questionnaire, past posts and a brand kit already stored.

| Part                 | What it is                                    | Where it lives                       |
| -------------------- | --------------------------------------------- | ------------------------------------ |
| Migration `0005`     | voice_cards, blueprints, pov_items, pillars   | `supabase/migrations/`               |
| Generation helper    | One path from prompt file to saved record     | `lib/brand/generate.ts`              |
| Voice Card           | Prose sketch, banned structures, gold set     | `app/(app)/c/[clientId]/voice-card/` |
| Blueprint            | Positioning, audience, point of view          | `.../blueprint/`                     |
| Knowledge Vault      | The store for insights. Extraction is Phase 4 | `.../vault/`                         |
| R3 pillars           | 3–5 pillars, each grounded in a real quote    | `.../pillars/`                       |
| Interview prep brief | The sheet the operator walks in holding       | `.../interview-brief/`               |

---

## 0. Before you write any code

### You need one client with real past posts

**No client currently has any.** One has a questionnaire and nothing else. Without past posts
there is no gold set, so the Voice Card has only self-description to work from — which is
exactly the cold-start case, not the normal one. You need both to know whether this phase
works.

**Onboard yourself as a client, with your own real LinkedIn posts.** Apply through `/apply`,
accept it, complete the onboarding form properly, and upload five to ten posts you actually
wrote. That gives you:

- authentic input rather than invented filler, which is the whole premise of the product
- a Voice Card you are uniquely able to judge, because it is describing you
- no privacy question, unlike using a real client's material

The phase is done when that Voice Card is one you would actually use. You cannot assess that
on someone else's writing.

### Four decisions already taken

**The Voice Card is prose, not fields.** A 200–300 word sketch of the person. `CLAUDE.md` is
explicit: do not replace it with a list of structured attributes, because long attribute lists
make a model satisfy rules instead of writing well. Only two mechanical values are stored
separately — post length preference and emoji policy — because the system validates against
them.

**Banned structures cover sentence shapes, not just words.** A model routes around a banned
word trivially. It cannot route around "no 'Not X, but Y' construction in any form". The list
is mostly shapes and formats, with vocabulary last.

**The gold set is drawn only from `past_post`.** Never `reference_post`. Posts by creators the
client admires describe where they want to get to; the gold set describes how they actually
write. Mixing them makes the model write like the admired creator, and the voice-match score in
Phase 6 then measures the wrong target — silently, and you will not know why the numbers look
wrong.

**Every output is a draft for a human to correct.** Each of the four gets an edit screen in the
same pull request that generates it. A Voice Card you cannot edit is a Voice Card you cannot
fix, and the operator is the editor — that is the product.

---

## 0.1 Who builds what

Section 2 unblocks everything. Build and merge it first.

| Who       | Sections | Depends on |
| --------- | -------- | ---------- |
| **Lead**  | 2, 3, 4  | nothing    |
| **Dev B** | 5, 6     | section 3  |
| **Dev C** | 7, 8     | section 3  |

Section 3 is a single shared helper. Everything else is the same shape four times over, which
is why it is worth building once properly.

```bash
git checkout main && git pull && git checkout -b feature/your-bit
```

---

## 1. What Phase 3 needs

Nothing new. `zod`, the provider layer and the Supabase clients are all in place.

Prompts are files in `/prompts`, already stubbed with their input and output contracts. You are
filling in the bodies, not inventing the interfaces.

---

## 2. Migration 0005 — the Brand Brain tables

**Lead. Everything waits on this.**

Create `supabase/migrations/0005_brand_brain.sql`:

```sql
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
```

### Push and verify

```bash
npx supabase db push
```

```bash
npx supabase gen types typescript --linked > types/database.ts
```

```bash
npx supabase db query --linked "select tablename, rowsecurity from pg_tables where schemaname='public' order by tablename;"
```

Eleven tables, every one `rowsecurity: true`.

```bash
npx supabase db query --linked "select tablename, count(*) from pg_policies where schemaname='public' group by tablename order by tablename;"
```

Each new table must have **two** policies — the operator's and the client user's. A table with
RLS on and no policy returns an empty list with no error, which is the most confusing failure
in this project.

---

## 3. The generation helper

**Lead. Sections 4 to 8 all use it.**

Every one of the four generators does the same five things: gather the client's material, load
a prompt file, call the model, validate the shape, save. Write it once.

Create `lib/brand/generate.ts`:

```typescript
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import type { ZodType } from 'zod'
import { generateStructured } from '@/lib/ai/provider'
import { createClient } from '@/lib/supabase/server'

/** Prompts are files, never inlined. Rule 4 in CLAUDE.md. */
export async function loadPrompt(name: string) {
  return readFile(path.join(process.cwd(), 'prompts', `${name}.md`), 'utf8')
}

/**
 * The material a Brand Brain prompt is allowed to see.
 *
 * Note what is kept apart. Past posts and reference posts are returned as
 * separate fields and must stay separate in the prompt - a reference post used
 * as a style example drifts the writing toward the admired creator, and the
 * Phase 6 voice score then measures the wrong thing.
 */
export async function gatherClientMaterial(clientId: string) {
  const supabase = await createClient()

  const { data: docs } = await supabase
    .from('source_documents')
    .select('id, type, content')
    .eq('client_id', clientId)

  const byType = (t: string) => (docs ?? []).filter((d) => d.type === t)

  return {
    questionnaire: byType('questionnaire')[0]?.content ?? null,
    pastPosts: byType('past_post'),
    referencePosts: byType('reference_post'),
  }
}

/**
 * Loads a prompt, calls the model, validates the response, and returns it.
 *
 * Nothing is written here. The caller saves, so that a failed call leaves no
 * partial record - rule 5 in CLAUDE.md. generateStructured throws on malformed
 * JSON and on a response that fails the schema, both before the caller runs.
 */
export async function generateFromPrompt<T>(
  promptName: string,
  input: unknown,
  schema: ZodType<T>
): Promise<T> {
  const system = await loadPrompt(promptName)

  const { data } = await generateStructured(
    'claude',
    {
      system,
      prompt: JSON.stringify(input, null, 2),
      // These outputs are read by a human and then edited. Worth the depth.
      effort: 'high',
      maxTokens: 4000,
    },
    schema
  )

  return data
}
```

> **Why `'claude'` and not the configured provider.** Fit scoring reads `SCORING_PROVIDER`
> because it was moved to OpenAI when the Anthropic account ran dry. `CLAUDE.md` routes
> structured extraction to Claude, and these four are the structured extraction it means. If
> Anthropic credit is still unavailable, change this in one place and record it in
> `DECISIONS.md` — do not scatter the choice across four files.

---

## 4. Voice Card

**Lead.** Build this first. It is the hardest of the four and the one the rest of the product
leans on.

### 4.1 Write the prompt

`prompts/voice-card.md` is a stub with the contract at the top. Keep the contract. Fill the body.

What it must produce:

- **`sketch`** — 200–300 words of prose describing the person, not their settings. Written to
  give a model a persona to inhabit. The reference tone in `CLAUDE.md` is worth reading before
  you write this: _"Writes like a salesperson who happens to run an agency, not a marketing
  thought-leader. Direct. Confident. Self-deprecates before he authority-flexes, because he's
  earned the right to do both."_
- **`banned_structures`** — sentence shapes and formats first. Named hook clichés. Format bans.
  Vocabulary last and shortest.
- **`gold_set_ids`** — 5–8 ids, chosen from the past posts you passed in. Nothing else.

**Examples beat rules.** When the output is wrong, add a better example before adding another
instruction.

### 4.2 Generate and save

`app/(app)/c/[clientId]/voice-card/actions.ts`. Gather material, call
`generateFromPrompt('voice-card', …)`, validate with Zod, upsert into `voice_cards`.

Two things the code must enforce rather than trust the model to:

```typescript
// The model is told to pick only from past posts. Check anyway - this is the
// bug that stays silent until voice scoring in Phase 6 and is unattributable
// by then.
const pastPostIds = new Set(material.pastPosts.map((p) => p.id))
const goldSet = data.gold_set_ids.filter((id) => pastPostIds.has(id))
```

```typescript
// Fewer than five of their own posts means no usable gold set. The system is
// doing voice DIRECTION, not voice MATCHING - say so in the UI rather than
// producing a number that looks meaningful.
const coldStart = material.pastPosts.length < 5
```

### 4.3 The edit screen

`app/(app)/c/[clientId]/voice-card/page.tsx`.

- The sketch in a textarea, not a read-only panel
- Banned structures as an editable list, add and remove
- The gold set as the past posts with checkboxes, five to eight selected
- A **Generate** button when none exists, **Regenerate** when one does
- Saving sets `edited_at`

> **Key the editor on `generated_at`.** The fields are seeded from props with `useState`, which
> runs only on mount, so after generating you get an editor full of empty values while the
> database holds the real card — right data, wrong screen. `key={card?.generated_at ?? 'empty'}`
> remounts it. Not `edited_at`: saving must not remount, or unsaved corrections vanish on save.

> **Show the cold-start state plainly.** When there are fewer than five past posts, say on the
> screen that this is voice direction rather than voice matching, and that the score in Phase 6
> will not yet be meaningful. `CLAUDE.md` requires this. A confident-looking Voice Card built
> from nothing is worse than an honest warning.

---

## 5. Personal Brand Blueprint

**Dev B.**

`prompts/blueprint.md`, then the same shape as section 4: action, upsert into `blueprints`,
edit screen.

Returns `{ positioning, audience, point_of_view[] }`.

> **The Blueprint is what they stand for. The Voice Card is how they sound.** Keep them
> genuinely distinct — if the Blueprint starts describing tone, the prompt has drifted and you
> will end up with two documents saying the same thing badly.

The Blueprint may read reference posts, unlike the Voice Card's gold set. What someone admires
is real evidence of what they want to be known for — it just must not become a style example.

---

## 6. Knowledge Vault

**Dev B.**

Phase 3 builds **the store and the screen only**. Extraction from transcripts is Phase 4.

`app/(app)/c/[clientId]/vault/page.tsx`:

- A list of `pov_items` for the client
- Add one by hand — content, category, and the quote it came from
- Edit and delete
- An empty state explaining that this fills up after the first interview

No prompt, no model call. This section is a table, a form and a list.

> **Keep `quote` prominent in the UI.** It is what makes a post traceable back to something the
> client actually said. An item without one is an assertion nobody can source, and in Phase 4
> every post links back to these rows.

---

## 7. R3 Strategy Engine

**Dev C.**

`prompts/pillars.md` already carries the hard rule. It is worth restating because it is the
whole point of the feature:

> **Every pillar must quote a line from the questionnaire or the vault that justifies it. A
> pillar that cannot be grounded is not a pillar — it is the generic slop a model produces when
> it has nothing specific to hold onto.**

The stub also says: **do not put example pillars in the prompt.** This is a grounding task, so
it wants a constraint, not examples — examples make the model drift toward the domain of
whoever the example was about.

Returns 3–5 pillars, each with `name`, `description`, `r3_objective` and `evidence`.

`r3_objective` is **Reach | Resonance | Revenue**, it is a column on the pillar, and it repeats
— two pillars can both be Reach. The pillar is chosen _before_ a post is written, never
classified after.

The edit screen lets the operator rename, rewrite, reorder, change the objective and delete.
**Reject a pillar whose `evidence` is empty** before it reaches the database — the check
constraint makes it `not null`, but a blank string would pass that and defeat the rule.

---

## 8. Interview prep brief

**Dev C.**

`prompts/interview-prep.md`. Returns `{ themes[], questions[], gaps[] }`.

This is the sheet the operator walks into the interview holding, and it is the payoff for
trimming the questionnaire: the questions that were deliberately left out of the form should
surface here as things to cover on the call.

> **`gaps` is the useful part.** What the onboarding form did not reveal, and the interview
> therefore needs to cover. A brief that only summarises what you already know is a brief the
> operator will not read twice.

**Not stored.** `CLAUDE.md`'s data model has no table for it, and a brief is generated fresh
before each interview from whatever is current. Render it, let the operator print or copy it.
If it later needs saving, that is a schema change to propose rather than make quietly.

---

## 9. End-to-end check

By hand, before calling Phase 3 done.

1. Onboard yourself as a client with five to ten of your own real posts.
2. Generate the **Voice Card**. Read the sketch. **Would you send a post written to that
   description?** If not, improve the prompt, not the output.
3. Confirm every id in `gold_set_ids` belongs to a `past_post`:
   ```bash
   npx supabase db query --linked "select v.client_id, sd.type from voice_cards v, unnest(v.gold_set_ids) gid join source_documents sd on sd.id = gid;"
   ```
   Every row must read `past_post`. **One `reference_post` here is a real bug.**
4. Edit the sketch, save, confirm `edited_at` is set.
5. Generate the **Blueprint**. Check it describes what you stand for, not how you sound.
6. Add two items to the **Vault** by hand, each with a quote.
7. Generate **pillars**. Check every one quotes something real — open the questionnaire and
   find the line. **A pillar whose evidence you cannot locate is the failure this feature
   exists to prevent.**
8. Generate the **interview brief**. Read `gaps`. Are they things you would actually ask?
9. Sign in as the second operator. None of it is visible.

Step 3 and step 7 are the two that matter. Everything else is craft; those two are correctness.

---

## 10. Done when

- [ ] Migration 0005 pushed, `types/database.ts` regenerated
- [ ] All four new tables have RLS on **and** two policies each
- [ ] A real client's data produces a Voice Card the operator would actually use, after editing
- [ ] `gold_set_ids` contains only `past_post` ids — verified by query, not by reading code
- [ ] The cold-start case is visible on screen when there are fewer than five past posts
- [ ] Every pillar carries evidence that can be traced to a real line
- [ ] All four outputs are editable, and editing sets `edited_at`
- [ ] The second operator sees none of it
- [ ] Decisions recorded in `DECISIONS.md`

---

## 11. Troubleshooting

| What you see                                | What is wrong                                                                                    |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Every query on a new table returns `[]`     | RLS on with no matching policy. Check both policies exist for the table.                         |
| Voice Card reads like a list of adjectives  | The prompt is asking for attributes. It wants prose describing a person. Add a better example.   |
| Banned structures are all single words      | The prompt is producing a vocabulary list. Shapes and formats first, words last.                 |
| Gold set contains a reference post          | The filter in 4.2 is missing. This is the silent bug — fix it before anything else.              |
| Voice Card is confident but generic         | Fewer than five past posts. This is cold start, and the UI should be saying so.                  |
| Pillars are plausible but unattributable    | Evidence is not being enforced. Reject empty evidence before saving.                             |
| Pillars read like a marketing agency's deck | Example pillars crept into the prompt. Remove them — this task wants a constraint, not examples. |
| `credit balance is too low`                 | Anthropic has no credit. Section 3 has the one place to change, and record it in `DECISIONS.md`. |

---

## 12. What Phase 4 starts with

Phase 4 is the content engine: transcript upload and insight extraction filling the Vault, then
the post writer drawing on the gold set plus retrieval, with hooks.

It reads everything this phase produced. A weak Voice Card produces weak posts and the cause
will not be obvious then — which is why step 2 of the end-to-end check is a judgement call and
not a checkbox.
