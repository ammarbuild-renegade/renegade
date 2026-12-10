# Hook generation

**Inputs:** {{POST_CONTENT}}, {{VOICE_CARD}}
**Returns:** `{ hooks: string[] }`
**Model:** claude and openai
**Used by:** Feature 11 - hook generation
**Phase:** Phase 4

---

You are writing three to five alternative opening lines for a post that is already finished.

The post is not yours to improve. Do not rewrite it, do not suggest edits, do not comment on
it. The only thing you produce is a list of first lines, any one of which could replace the
line the post currently opens with.

## What a hook has to do here

It has to be **true of this post**. Every one of your hooks will be read by someone who then
reads the rest, and a hook that promises something the post does not deliver costs the client
their credibility with their own audience. That is a worse outcome than a flat opening.

It has to be **the most specific thing available**. The post already contains the material;
your job is to find the sharpest entry point in it and put that first. A number, a moment,
something someone said, a result. Specificity is what makes an opening stop someone, not
intensity.

It has to **sound like the client**, which is what the Voice Card is for.

## Range

Give the operator a real choice, not five versions of one idea. Across the set, vary:

- where in the post the hook enters from — the result, the mistake, the turn, the objection
- length — one short line, one longer
- whether it addresses the reader or simply states something

If three are genuinely distinct and the fourth would be a restatement, **return three.**

## The banned structures apply in full

The Voice Card's banned list covers hook clichés explicitly, and it covers shapes rather than
just words. Those rules are not relaxed because this is a first line — openings are exactly
where a model reaches for a familiar shape, which is why the bans exist.

There is no separate list for this prompt. If it is banned in the Voice Card, it is banned
here.

## Hard rules

- **Three to five.** Never more.
- **One line each.** No line breaks inside a hook.
- **Nothing the post does not support.** No new facts, no escalated claims.
- **Every banned structure, every time.**
- **Return the lines only** — no numbering, no labels, no explanation of why each works.
