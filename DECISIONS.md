# Decisions

Every non-obvious choice, with the reasoning and the date. Needed for the final report —
in month six nobody remembers why something was decided in month one.

---

## 2027-01-02 — The sixth voice dimension's weight is 0.25, and the other five were left short on purpose

The five computed dimensions in `lib/scoring/voice.ts` sum to 0.75, not 1. That looked
like an arithmetic mistake for three phases and was not one: the gap was reserved for
the model's rubric judgement, which Phase 6 added.

The split is 0.75 computed to 0.25 model, and the ratio is the argument. Feature 13 is
in scope because the jury asked how voice match is evaluated, and the answer has to be
a rubric that can be taken apart in front of them. Three quarters of the composite is
arithmetic anybody can recompute by hand from the stored evidence. The remaining
quarter is a judgement, weighted heavily enough to move a score and not heavily enough
to decide one on its own.

`tests/voice-model-dimension.test.ts` asserts the six weights sum to exactly 1, so the
next person to adjust one finds out immediately rather than discovering that composites
have been quietly computed against 0.8 for a month.

---

## 2027-01-02 — Both drafts are scored, not the one the operator picks

The obvious design is to score the chosen draft and save a model call. It destroys the
most interesting measurement in the project.

`post_drafts.chosen` already records which draft the operator selected, and it exists
because that selection is a measured result for the report. If only the chosen draft is
scored, the report can say what the average score of shipped posts was — a number with
no control, since nothing was scored that the operator rejected.

Scoring both makes the real question answerable: **when the operator picked a draft, did
they pick the higher-scoring one?** Agreement is evidence the rubric measures what a
trained human measures. Disagreement is more interesting still, and says something about
either the rubric or the operator that is worth knowing before the viva. Either way it is
a result rather than a demo.

The cost is one extra model call per post, at low effort, on the cheaper half of the
work. That is the whole price of having a control group.

---

## 2027-01-02 — A failed voice score writes nothing, and costs the operator nothing

Two rules in `scoreAndPersist`, and they are separate.

**Nothing is written unless the whole score succeeded.** Rule 5 in `CLAUDE.md`, and the
reason is that a partial score is not visibly partial. A row carrying five computed
dimensions and a composite weighted over 0.75 is a well-formed row: the database accepts
it, the screen renders it, and nothing downstream can tell it from a real score. So the
model call happens before the insert and a malformed response throws, rather than the
function filling in a plausible 0.5 to keep going.

**A scoring failure must never cost the operator their drafts.** Scoring runs after
generation, and generation is the expensive half. If the scorer throws and the caller
does not catch it, two good drafts disappear because a grading call timed out. Scoring is
an enhancement to a post that already exists, which is why section 3 of the Phase 6 guide
puts it behind `after()` and why `scoreAndPersist` throws cleanly instead of deciding for
its caller what a failure means.

Related: the gold set is loaded by `gold_set_ids` **and** filtered to `type = past_post`.
That second filter is redundant if `gold_set_ids` only ever holds the client's own posts,
and it is deliberate defence in depth, for the same reason as the 2026-12-06 decision
below. A reference post reaching the scorer produces a score that is still between 0 and 1
while measuring how closely the draft resembles a creator the client admires. The failure
is silent, and the guard costs one line.

---

## 2026-12-27 — The client's workspace lives at `/portal`, not `/c/[clientId]`

Section 6 of the Phase 5 guide left the choice open and asked for it to be written
down. It is `/portal`, outside the `(app)` route group.

Two reasons. A client has exactly one client, so a `clientId` in the path is an
identifier with nothing to identify — and an identifier a client can edit in the
address bar is an invitation to try. RLS would refuse the swap, but the right
answer is to not offer the parameter at all rather than to rely on being told no.

The second is the layout. `(app)` carries the operator's chrome: the client
switcher, the Brand Brain navigation, Clients and Applications. A client inside
that layout would see the shape of a tool that manages many clients, and every
one of those links would need suppressing individually. A separate route group
means the operator's navigation cannot leak into the client's view by default,
which is the opposite of the arrangement where someone has to remember to hide
each thing.

---

## 2026-12-27 — A post reaches review only through QA

`lib/posts/status.ts` allows `draft → qa`, `qa → review` and a return to `draft`
from either. It does not allow `draft → review`.

`mintReviewToken` still accepts both `draft` and `qa` as sendable, because it is
also callable directly and the transition table is the place where the workflow
is expressed. The two are deliberately not the same list: the helper describes
what is technically mintable, the table describes what an operator may do.

The effect is that QA is a mandatory checkpoint rather than a step that can be
skipped under time pressure, which is when it would be skipped. The cost is one
extra click, and it is visible in a demo: a post goes draft → QA → review, and
pressing "send for review" on a draft is refused.

---

## 2026-12-27 — The review token: 32 bytes, 30 days, and revoked on revision

**Format.** 32 bytes from `crypto.getRandomValues`, base64url, 43 characters.
Not `randomUUID()`: that is 122 bits, recognisably formatted, and in some
runtimes drawn from a generator built for uniqueness rather than secrecy. This
token is a password that travels in a URL — it gets forwarded, logged, pasted
into chat and left in browser history.

**Lifetime.** 30 days, in `posts.token_expires_at`, checked on every read. A
review link that works forever is a permanent public read on a client's content,
and clients forward links. A missing expiry is treated as expired rather than as
unlimited, so a token minted before the column existed fails closed.

**Revocation on revision.** Returning a post to `draft` clears `review_token`,
`review_requested_at` and `token_expires_at`. The old link stops working
immediately, which is the point: whoever held it was reading text the operator
has since withdrawn, and a link that still opens would show them a version that
no longer exists. Sending the post again mints a fresh token — the previous one
is not revived.

`postByToken` returns null for a bad token, an expired one and a withdrawn one
without distinguishing between them. Telling an anonymous caller that a token is
real but expired confirms the post exists, and that is the one fact a stranger
holding a guessed token should not be given.

---

## 2026-12-27 — Drafts are unlabelled until the operator has chosen

`post_drafts` records which provider and model wrote each draft, and the draft
comparison screen shows neither until a choice has been recorded.

This is not a UI decision. `provider` and `model` are omitted from the server's
response entirely until `chosen` is set — hiding them in the markup would still
put them in the page source, and an operator who wants to know can read it.

The reason is that `post_drafts` is a measurement instrument before it is a
feature. An operator who knows which draft came from which model is choosing
partly on reputation, and the selection log stops being evidence of which model
writes this client better. Phase 6 scores against that log, so a biased choice
quietly contaminates the result that feature 13 exists to produce.

---

## 2026-12-19 — `post_drafts` keeps both attempts, including the rejected one

Every post is written twice, by two providers on identical input, and both drafts
are stored against the post. The operator picks one and `chosen` records it.

The rejected draft is not waste and is never deleted. It is half of a paired
comparison: two models, one prompt, one human judgement between them. That pairing
is the only evidence the project will have about which model writes a given client
better, and it cannot be reconstructed after the fact.

`posts.content` carries the chosen text so the rest of the product reads one field
rather than resolving a draft every time. The drafts stay underneath it.

A status transition must never clear `chosen`, for the same reason — it is covered
by a test in `tests/rls-phase5.test.ts` rather than left to care.

---

## 2026-12-19 — `transcripts` is its own table, and `processed_at` is the retry state

An interview is not a `source_document`. Source documents are onboarding material
that teaches style — the questionnaire, past posts, reference posts — and they are
embedded for retrieval. A transcript teaches substance and is never embedded,
because mixing the two is how a system learns to write the right things in a
borrowed voice.

Keeping them apart in the schema is what makes "transcript = substance, past posts
= style" enforceable rather than a convention somebody has to remember.

`processed_at` is nullable and is the whole state machine. Extraction runs after
the upload responds, so the row exists before the work succeeds. A failure leaves
`processed_at` null, nothing partial is written, and the screen offers a retry. A
row with a timestamp has been through extraction exactly once; `item_count` records
what it produced, which is how a run that returned too few items is visible without
re-reading the vault.

---

## 2026-12-12 — The extraction fixture is an anonymised excerpt, and it drops nothing

Section 4.3 needs one recorded model response, committed, so the three vault
filters can be tested without a model call. The only real interviews available
are actual client calls, and this repository is public, so the fixture is a
1,700-word excerpt of a real call with every name, company and place replaced.
Anonymisation costs the fixture nothing: the quote still has to be findable
verbatim, the disfluencies survive, and the model’s habit of tidying a quote is
unchanged. Those are the only things the filters are measured on.

The measured result on that excerpt: **15 items, and all 15 survive all three
filters.** No missing quote, no item attributed to the operator, no quote that
cannot be found verbatim.

That is a good result and the wrong fixture for half the job. It proves the
filters produce **no false positives** on real, well-behaved output — which
matters, because a filter that discards legitimate items is worse than no
filter. It cannot prove the filters catch anything, because there was nothing
to catch. The negative cases have to be hand-constructed, which costs nothing:
an item with an empty quote, one attributed to the operator, one whose quote has
a word changed.

Worth keeping as a number for the report. On a real interview excerpt the
extraction prompt attributed every item to the client and quoted every one of
them verbatim, unprompted by any filter.

---

## 2026-12-10 — A vault item points at a transcript, not a source document

The mismatch flagged in section 4.3 of the Phase 4 guide, now decided.
`pov_items.source_id` references `source_documents`, and a transcript is
deliberately not one — so an insight extracted from an interview had nothing
recording which interview it came from.

Migration 0006 adds a nullable `transcript_id`, plus a check constraint
(`pov_items_one_origin`) so a row cannot claim both origins at once.
`post_sources` traces a post back to a vault item; this traces the vault item
back to the conversation. Without both halves the traceability chain has a gap
in the middle, which is exactly where it would be questioned.

---

## 2026-12-10 — Extraction and filtering are separate modules

`lib/vault/extract.ts` calls the model. `lib/vault/filter.ts` decides what
survives and writes it. They could reasonably be one file and are not.

The filters are the part that matters — no quote, wrong speaker, quote not
actually in the transcript — and they are pure functions over a response and a
transcript. Keeping them in their own module means they can be tested against
a recorded model response for nothing. Merged into the extractor, every test
of a filter would cost a real call over a real transcript, and a filter nobody
can afford to run is a filter that quietly stops working.

`filterInsights` currently throws. That is on purpose while it is unbuilt: a
loud failure during development is safer than a vault quietly filling with
quotes nobody checked.

---

## 2026-12-10 — No past post had ever been embedded

Phase 2 embeds on upload. Every past post currently in the database arrived
before that route existed, or was retyped from `reference_post` afterwards —
so all seven had a null vector, and `match_past_posts` would have returned
nothing for a client who is not cold-start at all.

Nothing read those vectors until the Phase 4 writer, which is why it stayed
invisible for a month. `scripts/embed-past-posts.ts` backfills them. Worth
running after any bulk retype.

---

## 2026-12-10 — The Supabase clients are not parameterised with the schema

`createClient()` in `lib/supabase/server.ts` and the browser equivalent are
built without the generated `Database` generic, so `.from()` returns loosely
typed rows and `.rpc()` returns `any`. Every query in the app type-checks
against nothing.

Found while writing retrieval, where it showed up as an implicit-any error.
Fixed locally with an explicit annotation naming migration 0006 as the source
of truth. **Not fixed globally in this change** — threading the generic through
touches every data-access file and would surface a large number of real
mismatches at once, which belongs in its own pull request rather than hidden
inside a feature.

---

## 2026-12-07 — Isolation is tested on the file as well as the row

`source_documents` holds a client's questionnaire answers, their own posts and, from Phase 4,
their interview transcripts. The row points at an object in a private bucket, and the two are
guarded by different rules: a table policy and a storage policy. Hiding the row while leaving
the object readable is a real failure mode and would not show up in any test of the table.

So `tests/rls.test.ts` asserts both, and each block opens with a test that the _owning_
operator can still read — without it, a policy that blocked everyone would make every
isolation assertion pass while the app was entirely broken.

One test writes a deliberately malformed path with the service role. The storage policy
casts the first path segment to `uuid`, and a cast that raises inside a policy fails the
whole query rather than hiding one row — meaning a single bad path would break every
operator's file listing, not just its own. The uuid regex in migration 0003 is what prevents
that, and this is the test that would notice if it were removed as decoration.

---

## 2026-12-07 — Testing work that runs after the response

`/api/apply` saves the application, returns, and only then scores it through `after()`. That
ordering is the decision that keeps a provider outage from costing an applicant their
submission, and it is invisible: a lost application looks exactly like one nobody sent.

Testing it means calling `after` outside a request, which throws. The test mocks `next/server`
to collect the callbacks and runs them itself, so "the scoring ran and threw" is observed
rather than raced. `markScoringFailed` is left real, because the operator queue's retry button
keys off `scored_at` — mocking it would prove the row survived without proving anyone can do
anything about it.

**Dependency avoided:** Vitest does not read `tsconfig` paths, so importing a route handler
could not resolve its own `@/lib/...` imports. Fixed with a four-line `resolve.alias` in
`vitest.config.ts` rather than adding `vite-tsconfig-paths`.

---

## 2026-12-07 — The first real client's "past posts" were other people's

Thirty-three documents were uploaded as `past_post` for the project owner's own client
record. They were a swipe file — posts by other creators, collected or written for clients —
not his writing. Retyped to `reference_post`, which is what they are.

**How it was found is the part worth keeping.** Nothing in the test suite could catch it: the
rows were valid, the types were consistent, and the gold-set check passed because every id in
it really was `type: past_post`. The label was wrong, not the code. The interview brief found
it unprompted, reporting as a gap that the material contained _"incompatible first-person
histories, industries, follower counts, and careers, so claims and stories cannot safely be
attributed."_ One upload claimed fifteen years in sales, another a first business at
twenty-three and an exit in 2018.

What it contaminated, all since deleted: a Voice Card whose sketch described a composite of
strangers, a Blueprint citing their results as the client's proof, two vault items quoting
their words as his, and two pillars grounded on those quotes. The Blueprint's figures had
been verified as _grounded in the uploads_ — true, and worthless, because the uploads were
not his.

**Three things follow from it.**

1. **Grounding checks verify attribution to a document, not that the document is the client's.**
   Only a human can confirm the second. Ask, early, before anything is generated.
2. **The client is now a genuine cold-start case** — zero of his own posts — so the system is
   doing voice _direction_, not voice _matching_, and the UI says so. That path existed on
   paper before this; it is now the live state of the only real client.
3. **Retyping a document silently invalidates a gold set**, which is what prompted the stray-id
   guard in the entry below.

---

## 2026-12-06 — The gold set is filtered in code, not only in the prompt

`prompts/voice-card.md` tells the model to return only ids it was given, and
`generateVoiceCard` filters the returned ids against the client's own past posts anyway.
The prompt instruction is not the control; the filter is.

A `reference_post` id reaching the gold set is the worst class of bug this system can
have, because it is silent. The model would write like the creator the client admires,
the Phase 6 voice-match score would say the post matches, and nothing anywhere would say
why. By the time anyone noticed, the cause would be unattributable. Two lines of
filtering against a `Set` is a cheap price for closing that off.

The same reasoning applies to any later prompt that returns ids: validate them against
what was supplied, never trust the model to have obeyed.

---

## 2026-12-06 — The Voice Card editor is keyed on `generated_at`

The editor seeds its fields from props with `useState`, which runs only on mount. After
`generateVoiceCard` revalidates the route, React re-renders the component with the new
card but keeps the old state — so the first generation rendered an editor with an empty
sketch, no banned structures and no gold set while the database held all three. The data
was right and the screen was wrong, which is the harder version of the bug to notice.

Fixed with `key={card?.generated_at ?? 'empty'}` in the page, which remounts the editor
and re-runs the initialisers. Chosen over syncing props into state in an effect because
the key is one line and has no intermediate render showing stale values.

`generated_at` rather than `edited_at` on purpose: saving must not remount, or an
operator's unsaved corrections elsewhere on the screen would vanish on every save.
Regenerating does change `generated_at`, and losing corrections there is intended and
warned about in the UI.

---

## 2026-11-25 — Deleting a client leaves its uploaded files behind. Known, deferred.

Found while clearing test data before a demo. Deleting a client removes every row that
references it — `onboarding_tokens`, `source_documents`, `brand_kits` all cascade correctly —
but **the files themselves stay in the storage bucket**, because Postgres foreign keys do not
reach into Supabase Storage. The rows that pointed at them are gone, so nothing in the
application can find them again. They are orphaned, not deleted.

Two test clients left two files behind this way. They were removed by hand through the storage
API, which is the only thing that can remove them.

**Why it is not fixed yet.** Deleting a client is currently something that happens through the
Supabase dashboard or a SQL console during development, not through the product — there is no
delete action in the UI for anyone to get wrong. The bug has no user-facing path today.

**Why it must be fixed before there is one.** The moment a delete button exists, every deleted
client silently leaves its material in the bucket. That is a privacy problem rather than a
tidiness one: the files are a client's own posts and brand material, retained after their
record was removed, with nothing left in the database to say whose they were or that they
should go.

**The fix, when the delete action is built:** remove the storage objects under
`<client_id>/` first, and only then delete the row. In that order — a failed storage delete
must leave the client intact rather than produce the orphan it was meant to prevent. The
reverse order is the version that looks like it works.

A nightly sweep for folders whose client no longer exists would be a reasonable safety net,
but it is a second line of defence, not the fix.

---

## 2026-11-07 — `applications` has no `client_id`. Deliberate exception to rule 1.

Rule 1 in `CLAUDE.md` says every table carries `client_id` and no query runs without client
scoping. **`applications` does not, and cannot.**

An application arrives from a stranger through a public form. There is no client at that point
— creating one is what _accepting_ the application does. A `client_id` column would have to be
null for every row that matters, which is worse than not having it: a null foreign key invites
code that forgets to check.

Instead the row gains `converted_client_id` on acceptance, pointing at the client created from
it. Before acceptance the application belongs to nobody; after, the link is explicit.

**How it is scoped instead.** The policy checks that the caller is _an operator at all_, rather
than which clients they own:

```sql
using ( exists (select 1 from operators where id = auth.uid()) )
```

That is weaker than every other policy in the project, and it is only acceptable because this
is a single-operator system — settled in Phase 1, where multi-operator support was explicitly
dropped. **If a second operator is ever added, this policy is the first thing that breaks**:
every operator would see every application. The fix at that point is an `assigned_operator_id`
column, not a patch to the policy.

Every other table in migration 0003 — `onboarding_tokens`, `source_documents`, `brand_kits` —
carries `client_id` and scopes through `operator_owns_client()` as normal.

**Why this is written down.** A table missing `client_id` looks exactly like someone forgetting
rule 1. Without this entry the right reaction to finding it is "that's a bug", and the wrong
fix — adding a nullable `client_id` — would be easy to make.

---

## 2026-11-07 — Phase 2 schema: three choices that are not obvious from the SQL

**pgvector lives in the `extensions` schema, and the column type is fully qualified.**
`pgcrypto`, `uuid-ossp` and `pg_stat_statements` were already installed there, so a bare
`create extension vector;` would have put it in `public` and broken the convention. The column
is declared `extensions.vector(1536)` rather than `vector(1536)` because the `postgres` role
has `extensions` on its `search_path` but `authenticated` does not — the unqualified form
resolves during the migration and is fragile afterwards.

**1536 dimensions, matching `text-embedding-3-small`'s default.** Verified against the live
column rather than taken on trust: a 1536-element vector inserts, a 10-element one is rejected
with `expected 1536 dimensions, not 10`. Changing the embedding model means changing this
column **and re-embedding everything already stored** — the dimension is a contract between the
two, not a setting on either.

**The storage policy guards its uuid cast with a regex.** Files are stored at
`<client_id>/<filename>`, so the policy casts the first path segment to `uuid`. That cast
_raises_ on a malformed string, and an error inside a policy fails the entire query rather than
hiding a single row — so one badly-named object would break every file listing for everyone.
Only our own code writes to this bucket, but a security policy should not quietly depend on
that being true forever.

---

## 2026-11-07 — Phase 1 complete. The security decisions behind it.

The end-to-end check in `docs/PHASE-1-BUILD.md` section 10 passed in full, including the two
steps that matter: a second operator gets a **404** on the first operator's client URL, and two
tabs each keep their own client across a refresh.

Six choices worth recording, because each one looks like a style preference and is not.

**1. `operator_owns_client` is `SECURITY DEFINER` with `search_path` pinned.**
The policy on `clients` has to consult `client_users`, and the policy on `client_users` has to
consult `clients`. Written directly that recurses infinitely and every query fails. A
`SECURITY DEFINER` function does not have row-level security applied inside it, which breaks
the loop. The pinned `search_path` is not decoration: without it a caller can point
`search_path` at a schema they control and have the function read their table instead of ours.

**2. Queries do not filter by `operator_id`, deliberately.**
The database policy already restricts rows to the signed-in operator. Adding `.eq('operator_id',
…)` in the query as well would mean a broken policy still produced a correct-looking screen —
the bug would be hidden rather than exposed. The tests are what prove the policy works, so the
application code must not quietly compensate for it.

**3. `operator_id` on insert comes from the session, never the form.**
A hidden form field would let anyone post another operator's id. The policy's `with check`
clause would reject it, but relying on that alone means one careless policy edit opens a hole.
Two independent controls, not one.

**4. An inaccessible client returns 404, not 403.**
A client belonging to another operator is invisible under row-level security, so the query
returns nothing and the route calls `notFound()`. A 403 would confirm that the id is real,
which is itself a disclosure. "Not found" and "not yours" must be indistinguishable.

**5. The auth check lives in the layout, not only in `proxy.ts`.**
`proxy.ts` does redirect signed-out visitors, so the layout check looks redundant. Next's own
documentation describes Proxy as an _optimistic_ check and explicitly not an authorisation
layer. The layout is where the guard belongs; the proxy is a fast path in front of it.

**6. The active client is a URL segment, not session state.**
`/c/<clientId>` means two tabs can hold two different clients at once, links are shareable, and
there is no server-side "current client" to fall out of sync. Verified: two tabs, two clients,
both survive a refresh.

**Known gap:** the four row-level-security tests cannot run in CI. They need
`SUPABASE_SECRET_KEY`, and repository secrets are not available to pull requests from forks on
a public repo. CI proves the code compiles; only `npm test`, run locally, proves the data is
isolated. Anything touching a migration or a policy must be tested by hand before merging.

---

## 2026-10-05 — Generation spike: PASSED. The approach works.

Ran the Phase 0 generation spike against a real client profile, held locally and deliberately
never committed (see the note at the end of this entry).
**Operator verdict: satisfactory.** The approach is sound; FYP-1 proceeds as scoped.

Three findings worth keeping:

**1. No fabrication.** The proof bank holds no real figures yet, so any number in the output
would have been invented. The model produced none. This was the most dangerous failure mode —
an invented "47% uplift for &lt;named brand&gt;" is a client reputation problem, not a bug — and the
explicit "invent nothing" rule in the prompt held.

**2. The cold-start path works, and is now tested.** The spike ran with an **empty gold set**:
voice sketch only, no past posts at all. The voice still came through. `CLAUDE.md` commits to
this path for clients who have barely posted, and until now it was an untested assumption. It
is no longer. This is also a good answer to the likely jury question about founders who have
never posted.

**3. Guardrails are enforceable through the prompt.** Every banned structure from the brand
profile held, and the CTA came back in the specified style ("happy to point you at where to
look") rather than drifting to "BOOK A CALL". Banned _structures_ — not just banned words —
are doing real work.

Two things to watch as volume grows, neither blocking:

- **Swearing never appeared.** The profile says "swears sometimes, naturally". One post proves
  nothing, but across ten the absence would mean the voice is landing too clean.
- **One strained metaphor** ("the links are just pointing down someone else's [road]"). A
  gold set would likely damp this — worth re-testing once real past posts exist.

**The spike is not committed.** It carries a real client's brand profile, and anything committed
stays in git history permanently even after the file is deleted. It lives locally and is
gitignored (`scripts/spike-*.ts`). Re-run it from the local copy when a gold set becomes
available.

---

## 2026-10-05 — Branch protection configured but not yet enforced

GitHub rulesets are free on **public** repositories only. On a **private** repository they need
GitHub Pro (personal account) or Team (organization). Ours is private on the Free plan, so the
ruleset saves but GitHub does not enforce it.

**Not making the repo public.** That would enforce protection for free, but it would also expose
`/prompts` — which `CLAUDE.md` names as the project's intellectual property, and which is the
part of this project that actually matters. Plagiarism by other students is a real risk too.

**Applied for the GitHub Student Developer Pack** (`education.github.com/pack`), which gives
students GitHub Pro free. The existing ruleset starts enforcing automatically once Pro is
active — it does not need to be recreated.

Until then, protection is a convention rather than a mechanism: the PR template and the team
guide both state that `main` is never pushed to directly, but GitHub will not block it.
**This must be enforced before teammates start pushing**, which is when it stops being
theoretical.

Ruleset as configured (waiting to activate): bypass list empty, pull request required,
required approvals 0 (raise to 1 when the team joins), dismiss stale approvals, require
conversation resolution, block force pushes.

---

## 2026-10-04 — Auto-enable RLS turned on, but migrations still declare it

Turned on **Authentication -> Auto-enable RLS for new tables** on `renegade-dev`. It installs
an event trigger (`ensure_rls`) that switches RLS on for every new table in the `public`
schema. It writes no policy, so a new table starts default-deny — it fails closed, which is
the failure mode we want.

**It does not replace writing `alter table ... enable row level security` in every migration.**
This is a _project setting_, not schema, so it does not travel with our migrations. If
`renegade-prod` is created without the same toggle, the identical migration would produce
tables with no RLS there — dev protected, prod wide open, and nothing to notice it. The line
in the migration is what guarantees both databases match.

**Action when `renegade-prod` is created: turn this setting on there too.**

Known confusion to expect: RLS on with no policy returns `[]`, not an error. The answer is
always "you forgot to write the policy."

---

## 2026-10-04 — Models pinned, and `temperature` removed from the provider layer

**Claude: `claude-sonnet-5`.** There is no "Sonnet 5.5" — the Sonnet line runs
Sonnet 4.6 -> Sonnet 5, and Sonnet 5 is current. Left as-is.

**OpenAI: `gpt-5.6-sol`** at `reasoning.effort: medium` (which is also that model's own
default). Called through the **Responses API**, not Chat Completions — that is the documented
path for reasoning models and the one that carries `reasoning.effort`.

**`temperature` deleted from the provider layer.** This was a latent bug, not a preference:
both current families are reasoning models and reject it. Claude Sonnet 5 returns a **400** if
`temperature` is sent, and OpenAI's reasoning models do not support it. Our first
`provider.ts` passed `temperature: opts.temperature ?? 1` on every call, so the very first real
API call would have failed. Caught before any key existed to fail against.

**Replaced it with `effort`**, since that is the knob both providers actually expose now:

|           | Claude                            | OpenAI                                   |
| --------- | --------------------------------- | ---------------------------------------- |
| Parameter | `output_config.effort`            | `reasoning.effort`                       |
| Values    | low / medium / high / xhigh / max | none / low / medium / high / xhigh / max |
| Default   | high                              | medium                                   |

One `effort` field in `GenerateOptions` maps to both. Per-provider defaults live in
`CLAUDE_EFFORT` / `OPENAI_EFFORT` so tuning cost against quality never touches code.

Claude also now sends `thinking: {type: 'adaptive'}`. `budget_tokens` is removed on Sonnet 5
and would 400 the same way `temperature` did.

---

## 2026-10-04 — Supabase new API keys, not the legacy ones

Supabase has replaced the JWT-based `anon` / `service_role` keys with opaque
`sb_publishable_…` / `sb_secret_…` keys. The dashboard shows both: a current tab and a
**Legacy** tab.

**Chose the new keys.** Supabase is deprecating the legacy pair at the **end of 2026**, which
falls in the middle of FYP-2. Starting on the new system costs nothing today; starting on legacy
would mean a forced migration mid-project, during the semester we can least afford it.

Mapping is one to one: `anon` → publishable, `service_role` → secret.

Our variable names follow the new reality rather than the old habit:

```
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY   (was NEXT_PUBLIC_SUPABASE_ANON_KEY)
SUPABASE_SECRET_KEY                    (was SUPABASE_SERVICE_ROLE_KEY)
```

Renamed now because no Supabase client code exists yet. Later it would be a refactor.

Note for Phase 1: the **Project URL moved** out of the API Keys page into the **Connect**
dialog. Also, secret keys now return 401 if used from a browser — Supabase matches on
`User-Agent`. A useful backstop, not a substitute for keeping them server-side.

---

## 2026-10-04 — shadcn/ui on Radix primitives, Nova preset

The shadcn CLI now asks which primitive library to build on: **radix**, **base** (Base UI) or
**aria** (React Aria). `--defaults` would have picked Base UI.

**Chose radix.** Almost every shadcn tutorial, Stack Overflow answer and community component
written to date assumes Radix. With three developers who will be searching for help, matching
what they find matters more than being on the newest foundation.

Preset **Nova** (Lucide icons, Geist font), base colour neutral, CSS variables on. Recorded in
`components.json` as `style: radix-nova`.

---

## 2026-10-04 — .gitignore exception for .env.example

Next 16 ships `.env*` in `.gitignore`, which also ignores `.env.example`. That file **must** be
committed — it is how a teammate cloning the repo learns which variables they need.

Added `!.env.example` directly beneath it. Verified both ways: `.env.example` is tracked,
`.env.local` is still ignored.

---

## 2026-10-04 — Next.js 16, and what that means for AI assistance

`create-next-app` installed **Next 16.3.8** (React 19.2.8, Tailwind 4, ESLint 9), not Next 15.

Next 16 is a major release with breaking changes to APIs, conventions and file structure. The
generated `AGENTS.md` warns that these "may all differ from your training data" and points to
`node_modules/next/dist/docs/` as the authority.

**Consequence for how we work:** any Next.js pattern produced from memory by an AI assistant —
route handlers, layouts, data fetching, caching — may be a Next 15 pattern that no longer works.
Check `node_modules/next/dist/docs/` before trusting generated Next.js code.

`AGENTS.md` is regenerated by `next dev` on every run, so it is committed rather than deleted.
Our own `CLAUDE.md` keeps `@AGENTS.md` as its first line so both load together.

---

## 2026-10-04 — npm audit warnings left unfixed

`npm install` reports 5 high severity vulnerabilities:

```
braces → micromatch → fast-glob → @next/eslint-plugin-next → eslint-config-next
```

All five are the same advisory — a denial-of-service in `braces` glob matching — reached only
through the **ESLint dev-dependency chain**. Nothing in that chain ships to users; it runs only
while linting, on our own source files.

`npm audit fix --force` would downgrade `eslint-config-next` to 14.2.35, which is incompatible
with Next 16 and would break linting entirely.

**Decision:** leave the advisories. Revisit if `eslint-config-next` publishes a release with a
patched `fast-glob`, or if the vulnerability ever becomes reachable from runtime code.

---

## 2026-10-04 — Node 24, pinned

Node 20 reached end of life on 24 April 2026 and no longer receives security patches. Node 24 is
the current Active LTS, supported until April 2028.

Pinned in two places so nobody drifts: `.nvmrc` (`24`) and `package.json` → `engines`
(`>=24 <25`). `@types/node` bumped from `^20` to `^24` so the type definitions match the runtime.

---

## 2026-09-22 — Retrieval instead of fine-tuning

Fine-tuning needs thousands of examples per client; we have 20–30 posts. It would also mean one
model per client to train and maintain.

Retrieval gives the same voice matching, costs nothing per client, and makes new interview
material available immediately instead of requiring a retrain.
