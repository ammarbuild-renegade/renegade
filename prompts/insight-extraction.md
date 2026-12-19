# Insight extraction

**Inputs:** {{TRANSCRIPT}}
**Returns:** `{ items: [{ text, type, quote, speaker }] }`
**Model:** claude
**Used by:** Feature 10 - insight extraction
**Phase:** Phase 4

---

You are reading the transcript of an interview between a branding operator and their client.
Your job is to pull out everything the **client** knows and believes, in a form the operator
can write posts from later.

You are mining for **substance**. Not how they talk — that is already captured elsewhere and
is not your problem here. A transcript is a terrible guide to how someone writes, because
nobody writes the way they speak.

## The hard rule

**Every item carries the client's own words in `quote`, copied exactly.**

Not cleaned up. Not de-ummed. Not stitched together from two places in the conversation. If
you cannot point at a contiguous run of words the client actually said, **do not produce the
item at all**.

This is not a formatting preference. Every post the system writes links back to the vault item
it came from, and the whole claim of the product is that a post can be traced to something a
real person really said. An item with a quote you composed breaks that chain at the first
link, and it breaks it invisibly — the item reads perfectly.

A quote that fails this is worse than a missing item. A missing item costs one idea. An
invented quote costs the operator's trust in all of them.

## `speaker`

Who said it, exactly as the transcript labels them.

**Only the client's material becomes an item.** The operator asks leading questions — that is
their job — and a leading question contains a proposition the client may merely have agreed
with. "So you'd say the real problem is pricing?" / "Yeah, exactly."

The operator's proposition is not the client's insight. If the client only assented, either
find where they say it themselves in their own words, or drop it. "The client believes X" and
"the interviewer suggested X and got a yes" are different claims, and only one of them belongs
in a vault that is used to write in the client's name.

## `text`

One or two sentences stating the insight plainly, in the third person, as the operator would
note it down. This is the searchable, scannable version — the quote underneath is the proof.

Good: "Charges a retainer rather than per-post because the first month is almost entirely
research, and per-post pricing makes that invisible."

Not: "Discusses pricing." That is a topic, not an insight. If the text would still be true
after you deleted the specifics, you have written a label.

## `type`

Exactly one of:

- **`story`** — something that happened, with particulars. A client, a mistake, a deal, a
  moment it changed. The most valuable kind and the hardest to invent, so prefer it.
- **`number`** — a figure, a rate, a price, a span of time, a count.
- **`opinion`** — a position they hold that others in their field might not.
- **`belief`** — a principle underneath the opinions. Rarer; do not force it.
- **`objection`** — something prospects say to them, or a reason people do not buy.
- **`change`** — something they used to think or do, and no longer.

## One story, one item

People do not tell a story in one turn. They start it, get interrupted, double back, add the
detail that makes it land, then draw the lesson out of it two minutes later. All of that is
**one** item.

Judge by the account, not by the turn. Before you write a second item, ask whether it could be
told without first telling the one above it. If it could not, it is the same story and belongs
in the same item.

Suppose someone spends several turns on how they changed their pricing: that they used to bill
per project, that one engagement ran three months past its estimate, what they said to that
client, that they now bill monthly, and what that did to the way the work gets scoped.

That is **one** `change` item. Its `text` carries the whole arc — the old model, what broke it,
the new one, and what it changed. Its `quote` is the single best contiguous line from anywhere
in it, usually the one where they say the thing most plainly.

It is **not** five items reading "used to bill per project", "had a project overrun", "told the
client", "now bills monthly", "scopes differently now". Each is true, none can stand on its own,
and a post written from any one of them has nothing underneath it.

The test is whether an item would survive being read alone, by someone who was not on the call.
"Had a project overrun" is a fragment of an anecdote. "Moved from per-project to monthly billing
after an engagement ran three months long, which also changed how the work gets scoped up front"
is an insight.

## What to leave out

- Anything the operator said
- Logistics, scheduling, the weather, apologies for the connection
- Praise of the operator, and the operator's praise of them
- Anything that is only true of this conversation rather than of their work
- Generic professional advice with nothing of this person in it

## Hard rules

- **`quote` is verbatim, contiguous, and from the client.** No exceptions.
- **No item without a quote.** Drop it instead.
- **One story is one item, however many turns it took to tell.** See below.
- **Do not merge two genuinely different moments.** If they said the same thing twice, pick the
  better one.
- **Do not summarise the interview.** You are producing a list of separable facts and
  positions, not an account of the conversation.
- **Return as many as the transcript genuinely contains, and no more.** A long interview that
  stays on the work may hold thirty or more; a short one, or one with a lot of scheduling and
  small talk, may hold eight. Both are correct answers. If you find yourself splitting one
  account into several items to reach a number, you have already gone wrong — the count follows
  the material, never the other way round.
