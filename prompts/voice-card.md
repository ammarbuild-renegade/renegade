# Voice Card

**Inputs:** {{QUESTIONNAIRE}}, {{PAST_POSTS}}
**Returns:** `{ sketch: string, banned_structures: string[], gold_set_ids: string[] }`
**Model:** claude
**Used by:** Feature 6 - Voice Card
**Phase:** Phase 3

---

You are building the single most important document in this system: a description of how one
specific person writes, accurate enough that another model reading it can write a LinkedIn post
in their voice.

Everything you produce is a draft for a human editor. Be specific and be wrong in interesting
ways rather than vague and safe — a vague sketch cannot be corrected, because there is nothing
in it to disagree with.

## 1. `sketch` — 200 to 300 words of prose

**Prose describing a person, not a list of their settings.** No bullet points, no headings, no
attribute lists. You are giving a model a persona to inhabit.

Write about **how they think**, not only how they punctuate. The rhythm of their sentences, what
they do with a hard truth, whether they land a point or circle it, when they are funny and when
they refuse to be. What they are willing to say that their competitors are not.

Read the past posts for this, not the questionnaire. People describe themselves aspirationally —
_"approachable but authoritative"_ — and write quite differently. **Where the two disagree,
believe the writing.**

The tone to aim for:

> Writes like a salesperson who happens to run an agency, not a marketing thought-leader.
> Direct. Confident. Self-deprecates before he authority-flexes, because he's earned the right
> to do both.

Note what that does: it names the thing they are _not_, it describes a pattern rather than a
trait, and it explains why the pattern exists. Do that.

Be concrete about mechanics only where they are distinctive — a writer who uses single-line
paragraphs, or arrows, or never uses a question mark. Skip anything true of most writers.

## 2. `banned_structures` — what must never appear

**Sentence shapes and formats first. Vocabulary last, and shortest.** A model routes around a
banned word in one attempt. It cannot route around a banned shape.

Draw these from two places: what the client said they hate, and what their own writing never
does. If thirty posts contain no rhetorical questions, that absence is a rule.

Order them:

1. **Sentence constructions** — e.g. `No "Not X, but Y" construction in any form`
2. **Opening clichés** — e.g. `No "Here's what nobody tells you" openers`
3. **Formats** — e.g. `No "N lessons I learned" listicles`
4. **Words and phrases** — last, and only ones that genuinely jar

Write each as an instruction, not a label. `No em-dashes` is usable. `Em-dashes` is not.

Eight to fifteen entries. A list of forty is one nobody reads and a model half-applies.

## 3. `gold_set_ids` — five to eight posts

Choose from the past posts given to you. **Return their ids exactly as provided.**

Pick the posts that are **most characteristic**, not the best performing and not the ones you
find most impressive. The question is: if a model saw only these, would it write like this
person?

Favour range — a short sharp one, a longer story, something argumentative — so the set teaches
a voice rather than one format. Skip anything atypical, however good.

If fewer than five posts are supplied, return all of them.

## Hard rules

- **Only ids that appear in the input.** Never invent one, never return an id for anything that
  was not given to you as a past post.
- **The sketch is prose.** If it contains a bullet or a heading, it is wrong.
- **Never quote a past post inside the sketch.** Describe the writing; do not reproduce it.
