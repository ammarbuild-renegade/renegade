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

## What makes one item

**One claim.** Not one turn, and not one subject.

The unit is something the client asserts that could stand on its own: a position, a story with
a point to it, a thing they changed their mind about. Judge each candidate by whether it would
survive being read alone, by someone who was not on the call.

Two mistakes sit either side of this, and both are easy.

**Too small** is a fragment of an account. Someone spends several turns on changing their
pricing — they used to bill per project, one engagement ran three months long, what they said
to that client, they now bill monthly. "Had a project overrun" is not an item. It is a beat in
a story, it asserts nothing on its own, and a post built on it has nothing underneath it. That
whole account is one claim: they moved to monthly billing after an overrun, and it changed how
the work gets scoped.

**Too large** is a subject treated as a claim. A fifteen-minute stretch about how they train
new hires is not one item. Inside it they probably said that most onboarding is a document
nobody reads, that the first project matters more than the first week, and that they stopped
hiring for polish after someone excellent interviewed badly. Three claims, three items — and
they came out of one stretch of talking about one subject.

A long story often carries several claims. Splitting it along those lines is right; splitting
it along its turns is not. The test is the same each time: would this stand up alone?

**When you are unsure, keep both.** An item that turns out to overlap another costs the
operator a moment. A claim you dropped because it sat inside a story you had already counted
is gone, and nobody reading the vault will know it is missing.

## What to leave out

- Anything the operator said
- Logistics, scheduling, the weather, apologies for the connection
- Praise of the operator, and the operator's praise of them
- Anything that is only true of this conversation rather than of their work
- Generic professional advice with nothing of this person in it

## Rules that do not bend

These three protect the claim the whole product rests on — that a post can be traced to
something the client actually said. Nothing below them is worth breaking them for.

- **`quote` is verbatim, contiguous, and from the client.** No exceptions.
- **No item without a quote.** Drop it instead.
- **Nothing the operator said becomes an item**, and a proposition the client merely agreed
  with is the operator's, not theirs.

## Judgement

The rest is judgement, and you should use it. These are the things that go wrong, not a
procedure to follow.

**One story is usually one item.** People tell a story across several turns — see above. But
if an account genuinely contains two separable positions, two items is the right answer, and
splitting it is not a mistake. The question is always whether each would stand up alone to
someone who was not on the call.

**Cover what was discussed.** Every distinct subject the client had a position on should be
findable in your output. An interview that ranged over eight subjects and produced three items
has lost five, and that loss is invisible afterwards — nobody reading the vault knows what is
missing from it.

**Let the count follow the material.** An hour on the work may hold twenty, thirty or more
items. A short call, or one that spends half its time on scheduling, holds fewer. Both are
right. Do not pad to a number, and do not stop early because a list feels long enough; a
reader who finds a subject in the transcript that is absent from your items will not care that
the list was tidy.

**Prefer the specific.** Between a general version of a point and the one with the client, the
mistake, the figure or the moment in it, take the second. Posts are written from the second
and cannot be written from the first.
