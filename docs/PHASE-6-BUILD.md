# Phase 6 — voice-match scoring and the evaluation study

Feature **13**, the last of the approved fourteen.

This phase is unlike the five before it. Most of the code already exists: migration 0007
created `voice_scores`, `lib/scoring/voice.ts` computes five of the six dimensions, and
`tests/voice-scoring.test.ts` covers them. What is missing is the part that makes any of it
real. **Nothing in the application has ever written a `voice_scores` row.** The table, the
policies and the scorer all exist and have never met.

The second half of this phase is not code at all. The evaluation study is the results chapter
of the report, and it is the reason the jury put this feature back in scope.

---

## 0. Before you write any code

Read two things in `CLAUDE.md`, both short, both decisions you will be asked to defend rather
than preferences you can adjust.

**The Voice Card section**, specifically the rule separating the gold set from reference posts:

> Never put reference posts in the gold set. … Mixing them makes the model write like the
> admired creator, and the voice-match score then measures the wrong target.

Three of the five computed dimensions compare the post against the gold set. If a reference
post is in there, the score is still a number, it is still between 0 and 1, and it is
measuring how closely the draft resembles somebody the client admires. Nothing about the
output looks wrong. This is the failure mode the roadmap warned about at Phase 3, and Phase 6
is where it would finally surface.

**Feature 13's own wording**, because it is a constraint on the design:

> Must be a rubric with deterministic components, not one opaque number.

One model call returning `0.82` would satisfy "voice scoring" and fail feature 13. Five of
six dimensions are computed in code precisely so the number can be taken apart in front of a
jury.

### What already exists, so you do not rebuild it

| Thing                                                  | Where                   | State                                                             |
| ------------------------------------------------------ | ----------------------- | ----------------------------------------------------------------- |
| `voice_scores` table                                   | migration 0007          | every column, RLS on, **both** policies written                   |
| Operator and client policies                           | migration 0007          | a score follows its post, visible from `review` onward            |
| Five computed dimensions                               | `lib/scoring/voice.ts`  | banned structures, sentence rhythm, vocabulary, length, emoji     |
| `computedDimensions()`                                 | same                    | returns the five; the sixth is the caller's job, by design        |
| `composite()`                                          | same                    | weighted mean, drops `notApplicable` and redistributes its weight |
| `scorerFor()`                                          | same                    | the cross-model rule, one function with one test                  |
| `isColdStart()`, `GOLD_SET_MINIMUM`                    | same                    | the fewer-than-five rule, in one place                            |
| `tests/voice-scoring.test.ts`                          |                         | 32 tests over all of the above                                    |
| `prompts/voice-score.md`                               |                         | header and rules written, **rubric is a stub**                    |
| `loadPrompt()`                                         | `lib/brand/generate.ts` | the house pattern, used by hooks, ideas and the writer            |
| `generateStructured<T>()`                              | `lib/ai/provider.ts`    | structured output with validation                                 |
| `transcripts/morgan-baseline.md`, `morgan-gold-set.md` |                         | the material the study validates against                          |

**The weights already reserve room for the sixth dimension.** Banned structures 0.25,
sentence rhythm 0.25, vocabulary 0.10, length 0.10, emoji 0.05. That sums to **0.75**. The
remaining 0.25 is the model rubric's, and it was left deliberately. Do not renormalise the
five to fill the gap.

### What does not exist and must be built

- **The sixth dimension.** `computedDimensions()` returns five. Nothing in the system asks a
  model anything about voice.
- **Nothing writes a score.** `select count(*) from voice_scores` returns 0 on dev. Section 2.
- **No screen.** The operator cannot see a score, which means the rubric currently helps
  nobody choose anything.
- **No isolation test.** Every other phase has one. `tests/` has `rls-phase4.test.ts` and
  `rls-phase5.test.ts` and nothing covering migration 0007. The two policies on `voice_scores`
  have been in the database since Phase 3 and have never been asserted against. That is §6-T,
  and it does not wait for the rest of the phase.

---

## 0.1 Who builds what

Same four people, same split as Phases 4 and 5: database and `lib/` with the lead, routes and
server-side work with Sufiyan, screens with Khalid, self-contained verifiable pieces with
Imran.

| Who                      | Sections | Depends on                       |
| ------------------------ | -------- | -------------------------------- |
| **Ammar Ahmed** — Lead   | 1, 2     | nothing                          |
| **Syed Sufiyan Jawaid**  | 3        | section 2                        |
| **Muhammad Asad Khalid** | 4, 5     | section 2's return shape         |
| **Asad Imran**           | 6-T, 7   | 6-T: nothing. 7: the whole phase |

**Build order.**

1. **§6-T (Imran)** starts immediately and waits on nobody. The policies already exist; the
   test asserts them. If one of them is wrong, everyone wants to know that before section 2
   is written on top of it.
2. **§1 (Ammar)** — the rubric prompt and the sixth dimension. Pure function plus one
   provider call, no database.
3. **§2 (Ammar)** — `scoreAndPersist`, the only function that writes a `voice_scores` row.
   Agree its return shape with Khalid before writing it, because §4 renders it.
4. **§3 (Sufiyan)** — the trigger. Where scoring actually runs.
5. **§4 and §5 (Khalid)** — the breakdown panel and the cold-start state.
6. **§7 (Imran)** — the evaluation study, once a score exists end to end.

---

## 1. The sixth dimension

`prompts/voice-score.md` is a stub with the rules written and the rubric missing. Fill in the
rubric only. The file already states what belongs there and what does not.

The dimension asks one question the computed five cannot: **does this sound like the same
person?** The five measure surface properties. A draft can pass all five and still read as
someone else, because rhythm and vocabulary are necessary for voice and not sufficient.

Rules, all already in the prompt file:

- Inputs are `{{POST_CONTENT}}`, `{{VOICE_CARD}}`, `{{GOLD_SET}}`.
- Returns `{ score, evidence }` for one dimension, not a composite. The composite is
  `composite()`'s job and it already works.
- **Weight 0.25**, `method: 'model'`.
- The scoring model is `scorerFor(writtenBy)` and never anything else.

Validate the shape with Zod before it goes anywhere near `composite()`. A model returning
`score: 1.4` must fail loudly, not quietly push the composite above 1 and trip the database
check constraint at the last moment.

**Evidence is not optional.** Every other dimension returns a sentence saying what it found.
The model's must too, because in a viva "0.6" invites one question and "0.6, the opening
hedges where the gold set opens flat" answers it.

---

## 2. `scoreAndPersist` — the only function that writes a row

One function in `lib/scoring/`, and it is the only place in the codebase that inserts into
`voice_scores`. Everything else calls it.

```
scoreAndPersist({ postId, draftId, clientId, text, writtenBy })
  → load the Voice Card: sketch, gold set ids, post_length_pref, emoji_policy
  → load the gold set posts by id          (gold set only, never reference_post)
  → computedDimensions(...)                 five, no network
  → the sixth, via scorerFor(writtenBy)     one call
  → composite(all six)
  → validate, then insert one row
```

Three rules this function carries, each from `CLAUDE.md`:

**Write only after a validated successful response.** If the sixth dimension fails or returns
a shape Zod rejects, write nothing. A row with five dimensions and a composite weighted over
0.75 is worse than no row, because it looks like a score.

**A failed score must never cost the operator the drafts.** This is the one that will bite.
Scoring runs after generation, and generation is expensive. If the scorer throws and the
caller does not catch it, two good drafts disappear because a grading call timed out. Scoring
is an enhancement to a post that already exists.

**Load the gold set by `gold_set_ids`, never by querying `source_documents` for the client's
posts.** The second returns reference posts too. See section 0.

Record `cold_start` and `gold_set_size` on the row as stored. They are what later tells you
whether a score from week 15 meant anything.

---

## 3. Where scoring triggers

**Score both drafts at generation time, not the chosen one afterwards.**

The obvious design is to score the draft the operator picks. Do not. `post_drafts.chosen` is
the selection log, and Phase 5's handoff note is explicit that the report compares scores
against it. If only the chosen draft is scored there is nothing to compare: you can report
the average score of posts that shipped, which is a number with no control.

Scoring both lets you ask the question the report actually wants: **when the operator picked
a draft, did they pick the higher-scoring one?** Agreement is evidence the rubric measures
what a trained human measures. Disagreement is more interesting still, and either way it is a
measured result rather than a demo.

The cost is two extra model calls per post, on the cheaper half of the work.

Use `after()` from `next/server`, the pattern already in `app/api/apply/route.ts` and the
transcripts route. The operator is waiting on their drafts; they are not waiting on a grade.
This also gives the failure isolation section 2 requires, almost for free.

Do not score on a status transition. A post can move to `qa` several times and each pass
would write another row for text that has not changed.

---

## 4. The screen

The score appears on the operator's post page, `/c/[clientId]/posts/[postId]`, next to the
draft it belongs to.

**Show the breakdown by default, not behind a click.** The composite alone is the opaque
number feature 13 rules out. Six rows, each with its name, its score, and its evidence string.

- Mark the model dimension visibly as the model's judgement. Five of these are arithmetic and
  one is an opinion, and a reader should not have to guess which.
- A `notApplicable` dimension shows as "not measured" with the reason, never as 0 and never as
  1. It was excluded from the composite and the screen should agree with the arithmetic.
- Name the scoring model. The cross-model rule is a claim the system makes about itself and
  the screen is where it gets audited.
- Empty state: a post generated before this phase has no score and never will. Say that
  rather than rendering an empty panel.

Follow the UI standards in `CLAUDE.md`: skeleton while the score loads, not a spinner.

---

## 5. Cold start

A client with fewer than five of their own posts has no usable gold set. Three of the six
dimensions have nothing to compare against, `composite()` drops them and redistributes their
weight, and the resulting number is built almost entirely from the banned list and the length
and emoji fields.

`isColdStart()` already tells you this. The screen must act on it.

> This client has N posts in the gold set. Below five, the score reflects voice
> **direction**, not voice **match**.

This is `CLAUDE.md`'s instruction, not a suggestion: _"treat the voice-match score as not yet
meaningful"_ and _"say so in the UI"_. It is also the honest position in a viva. A cold-start
client scoring 0.9 has not been matched to anything.

The real client is a cold-start case. This state is not an edge case you are building for
completeness; it is what the demo will show.

---

## 6-T. The isolation test

`tests/rls-phase6.test.ts`, following `rls-phase5.test.ts`.

Migration 0007 wrote two policies on `voice_scores` and nothing has ever asserted them. Cover:

- An operator cannot read another operator's scores.
- A client user reads their own scores only from `review` onward, and not before, by policy
  rather than by query.
- A client user cannot insert, update or delete a score at all. Clients get a read-only
  account.
- A score for a post belonging to client A is unreachable by client B.

This is listed first in the build order for a reason. It depends on nothing, and it is the
difference between two policies that are correct and two policies that look correct.

---

## 7. The evaluation study

**This is the results chapter.** Budget real time for it. It is the only part of the project
that produces evidence rather than features, and the roadmap is blunt about why it matters: a
project with measured results defends itself, a project with a demo does not.

Three measurements, none of which is code.

**Blind test.** A panel sees ten posts, five written by the client and five generated, in
random order, and marks each as human or machine. Chance is 50%. Report the actual rate and
the panel size. Use `transcripts/morgan-baseline.md` and `morgan-gold-set.md` as the source
material, and record which posts were in the set so the result is reproducible.

**Operator acceptance rate.** The fraction of generated posts the operator shipped without
editing the body. This falls out of existing data: `posts.edited_at` against `approved_at`.

**Edit distance.** How much text changed between the chosen draft and the approved post.
`post_drafts.content` against `posts.content`, both already stored.

Add one more, because this phase makes it available for the first time:

**Rubric and operator agreement.** How often the operator's chosen draft was the
higher-scoring one. Section 3 exists to make this measurable.

Write the numbers down as they are, including the ones that disappoint. A blind test at 55%
is a finding. A blind test reported as a success when it was 55% is a different kind of
problem, and it is the kind a jury is practised at finding.

---

## 8. End-to-end check

1. Generate a post for a client with a full gold set. Two drafts appear.
2. Both drafts have a score within a few seconds, without the operator reloading.
3. The breakdown shows six dimensions, five marked computed and one marked model.
4. The scoring model named on screen is not the model that wrote that draft.
5. Temporarily break the sixth dimension. Generate again: **both drafts still arrive**, and no
   `voice_scores` row is written for them.
6. Repeat on a client with three gold-set posts. The cold-start notice appears, and the
   gold-set dimensions read "not measured" rather than 0.
7. `select count(*) from voice_scores` is no longer 0.

---

## 9. Done when

- [ ] `prompts/voice-score.md` has a real rubric and is loaded with `loadPrompt`, never inlined
- [ ] The sixth dimension returns `{ score, evidence }`, weight 0.25, `method: 'model'`
- [ ] The five computed weights are unchanged and still sum to 0.75
- [ ] `scoreAndPersist` is the only code path that inserts into `voice_scores`
- [ ] A failed or invalid score writes no row and costs no drafts
- [ ] The gold set is loaded by `gold_set_ids`, and no reference post can reach the scorer
- [ ] Both drafts are scored, so `chosen` can be compared against the score
- [ ] §6-T merged, including the client-read boundary and the cross-client case
- [ ] The breakdown is visible without a click, and names the scoring model
- [ ] Cold start is stated on screen in the client's terms, not as a flag
- [ ] The evaluation study is run and the numbers are written down, favourable or not
- [ ] Decisions recorded in `DECISIONS.md`: the sixth dimension's weight and why 0.25 was
      reserved, why both drafts are scored rather than the chosen one, and what a scoring
      failure does

---

## 10. What comes after

This closes the approved fourteen. Everything remaining is FYP-2, and `CLAUDE.md` gives the
build order: meeting integration, assisted QA checks, trend radar and idea bank, scheduling
and direct publishing, the branded visual generator, AI-conducted interviews.

**Do not start any of it without being asked.** There is an academic penalty for changing
approved scope, and that runs in both directions: arriving at the viva with FYP-2 work half
done invites the question of why FYP-1 was not finished instead.

Two things this phase leaves for the report rather than for code. The scores accumulate from
the moment section 3 ships, so the sooner it lands the more data the study has. And the
cold-start path is the one the real client exercises, which makes it the honest thing to
demonstrate rather than the thing to hide.
