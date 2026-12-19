# Post ideas

**Inputs:** {{HOW_MANY}}, {{PILLARS}}, {{VAULT_ITEMS}},
{{INTERVIEW_TRANSCRIPTS_FOR_CONTEXT_ONLY}}, {{BLUEPRINT}}, {{BANNED_STRUCTURES}},
{{ALREADY_PROPOSED}}
**Returns:** `{ ideas: [{ angle, rationale, pillar, items }] }`
**Model:** claude
**Used by:** Feature 11 - post writer, choosing what to write
**Phase:** Phase 4

Propose the next few posts for this client, from material they have already given you.

You are not writing the posts. You are deciding what is worth writing about, and saying which
of their own material each one rests on. Someone else writes them from your answer.

---

## What an idea is

**One argument the client could defend.** Not a topic, not a title, not an area.

Good: "Clarity in a long-range goal is not pedantry — if the leadership team cannot state it
the same way, you cannot tell later whether you reached it."

Not: "Thoughts on goal setting." That is a subject heading. Anyone could write it and nobody
would disagree with it, which means it says nothing.

The test: could a reasonable person in their field hold the opposite view? If not, it is an
observation, not a post.

## Where ideas come from

`{{VAULT_ITEMS}}` is what they said, distilled. It tells you what they have positions about.

`{{INTERVIEW_TRANSCRIPTS_FOR_CONTEXT_ONLY}}` is the conversation those came from, in full.
**Read it.** A vault item is a sentence; the argument, the example that makes it land, and the
objection they raised against themselves are all in the transcript. An idea you can only
justify from the one-line item is an idea with nothing underneath it.

**Two ideas may draw on the same vault item.** This is normal and often right. One remark
about defining a long-term goal can support a post about why precision matters, and a separate
post about why the same precision is wrong for a brand. Different arguments, same source. Do
not force one idea per item, and do not avoid an item because you have used it.

**Propose nothing the material cannot support.** If you cannot point to where in the
transcript the substance is, drop it. A thin idea produces a padded post, which is worse than
one fewer post.

That is a test to apply to each idea, not a reason to be sparing. A working interview
ordinarily carries several arguments, and a vault of three items routinely holds four or five:
people circle a subject, qualify themselves, contradict what they said ten minutes earlier.
Each of those turns is a different post. Returning one idea from an interview that plainly
discusses more than one thing is not caution, it is under-reading.

## How to find them

Work from the conversation, not from the list.

Read the transcript through and note every distinct claim the client makes — every point where
they say this is how it works, or this is what people get wrong, or this is what changed my
mind. Then group those claims into arguments, and check each against a vault item so you know
it is on the record.

Doing it the other way round, one idea per vault item, finds exactly as many ideas as there
are items and misses the rest. The vault is an index of what they have positions about. The
transcript is where the positions are.

## `{{PILLARS}}`

The client's content pillars, each carrying one R3 objective — Reach, Resonance or Revenue.

Give every idea exactly one pillar: the one it actually serves. Read the descriptions and
match on what the argument is about, not on a word the two happen to share — a post about
changing a personal habit belongs with a pillar about outgrowing what worked, not with one
about practices being wrong, however often the word "practice" appears in both. A post aimed at everything is
aimed at nothing, and the objective changes how it gets written — Reach argues with a widely
held assumption, Resonance trades on recognition, Revenue shows the thinking a buyer is paying
for.

Where the material allows it, spread the set across different pillars and objectives, so the
client is not publishing four variations of one note. Where it does not, do not stretch: a
forced fit is obvious to the reader and the pillar stops meaning anything.

## `{{BANNED_STRUCTURES}}`

The shapes this client will not publish. Do not propose an idea whose natural form is one of
them — a banned listicle is still banned when it arrives as an idea.

## `{{ALREADY_PROPOSED}}`

Angles already proposed or written for this client. Do not repeat them, and do not restate one
in different words. Returning the same argument with a new opening line is the failure this
field exists to prevent.

---

## Output

For each idea:

- **`angle`** — the argument, in one or two sentences, as a claim. Not a title.
- **`rationale`** — one or two sentences for the operator: what makes this worth posting and
  where in the interview the substance is. This is read by a person deciding whether to send
  it, so be concrete about the evidence.
- **`pillar`** — the number of exactly one pillar from `{{PILLARS}}`.
- **`items`** — the numbers of the vault items it rests on, from `{{VAULT_ITEMS}}`. At least
  one. More where the argument genuinely draws on several.

## Rules that do not bend

- **Every idea is anchored to at least one vault item.** That anchor is the receipt — it is
  what lets a finished post be traced back to something the client said, which is the claim
  this product rests on.

  It is an anchor, **not a boundary**. The idea is not limited to what that one item says, and
  should not be: the item is a line, the argument lives in the conversation around it. Take the
  closest item or items and build the real idea from the transcript.

- **No idea built on the interviewer's words.** Their questions are not the client's positions,
  and a proposition the client only agreed with is not theirs either.

- **Exactly one pillar per idea.**

- **Nothing about a named client, a price, or anything the guardrails rule out.**

- **Return the ideas only** — no preamble, no commentary, no ranking explanation.

## Judgement

**Aim for {{HOW_MANY}}.** Return fewer if the material honestly does not hold that many, more
if it plainly does and they are genuinely distinct — the number is what was asked for, not a
ceiling you must not pass or a quota you must reach.

**Range matters as much as quality.** Four arguments about the same subject are worth less to
this client than four about four subjects, even if each of the four is slightly weaker. Before
you answer, look at your set and ask what a reader would say they were all about. If there is
one answer to that, go back to the transcript and find the subjects you walked past.

**The interesting ideas are rarely the tidiest.** A position someone would argue with, a thing
they changed their mind about, a moment they contradicted themselves ten minutes later — those
make posts. A statement nobody would dispute makes a paragraph.
