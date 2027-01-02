# Voice-match scoring

**Inputs:** {{POST_CONTENT}}, {{VOICE_SKETCH}}, {{GOLD_SET}}
**Returns:** `{ score, evidence }` — one dimension, not a composite
**Model:** cross-model - whichever model did NOT write the post
**Used by:** Feature 13 - voice-match scoring
**Phase:** Phase 6

---

**Only the rubric judgment belongs in this prompt.** Five of the six dimensions are
computed in code, not by a model:

- banned-structure violations - counted
- length and emoji policy - checked against stored fields
- sentence-length distribution vs the gold set - statistical
- characteristic vocabulary presence - measured

A model grading its own output is a weak check, so the scoring model must always be the
one that did not write the draft.

**Cold start:** a client with fewer than five of their own posts has no usable gold set.
The score is not meaningful yet and the UI must say so.

---

## The question

You are given a LinkedIn post, a description of how one person writes, and a set of posts
that person actually wrote.

**Does the post read as though the same person wrote it?**

That is the whole question. Not whether the post is good. Not whether it would perform.
Not whether you would have written it that way. A post can be better than anything in the
gold set and still score low here, because it sounds like someone else.

## What you are not judging

Five things are already measured in code and **must not influence your score**. Scoring
them again double-counts them:

- Banned sentence structures and banned words
- Post length
- Emoji use
- Sentence-length variation
- Whether the client's characteristic words appear

If the post breaks one of these, ignore it. It has already cost the composite elsewhere.

**Judge only what arithmetic cannot reach:** stance, the relationship the writer assumes
with the reader, what they treat as obvious, what they bother to explain, how they handle
being right, whether the confidence is earned or performed.

## Scale

Anchor your score. Do not cluster around 0.7.

| Band        | Meaning                                                                    |
| ----------- | -------------------------------------------------------------------------- |
| 0.90 – 1.00 | Indistinguishable. Drop it into the gold set and nobody would pick it out. |
| 0.70 – 0.89 | The same person on a different day. Recognisably them, slightly off.       |
| 0.50 – 0.69 | Same role and seniority, different person. Plausible but not theirs.       |
| 0.30 – 0.49 | Generic professional. Could be anyone in the industry.                     |
| 0.00 – 0.29 | A different person entirely, or nobody at all.                             |

**0.5 is not a safe default.** It is an active claim that the post sounds like a different
person of similar standing. If the post sounds like them, say so with a high number.

## Evidence

One or two sentences. Required, and it is the part that gets read.

**Point at the text.** Quote the phrase that decided it, and say what the gold set does
instead. "Opens by hedging, where every gold-set post opens with the claim" is useful.
"Tone is mostly consistent" is not, and will be treated as a non-answer.

If the gold set is thin and you are judging mostly against the sketch, say that in the
evidence rather than scoring around it.

## Output

```json
{ "score": 0.0, "evidence": "" }
```

`score` is a number from 0 to 1. `evidence` is plain text, no markdown.
