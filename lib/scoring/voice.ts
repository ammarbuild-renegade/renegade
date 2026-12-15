/**
 * Voice-match scoring. Feature 13, and the answer to the jury's question
 * about how voice match is evaluated.
 *
 * CLAUDE.md requires "a rubric with deterministic components, not one opaque
 * number", so the composite is built from six named dimensions, five of which
 * are computed here in code and can be recomputed by hand from the stored
 * evidence. Only the sixth asks a model anything.
 *
 * Every dimension returns a score in [0, 1] and the evidence behind it. The
 * evidence is the point: a number with no evidence cannot be defended in a
 * viva and cannot be debugged when it is wrong.
 *
 * This module is deliberately free of database and model calls. It takes the
 * post, the Voice Card fields and the gold set as plain values, which is what
 * makes it testable without a network - see tests/voice-scoring.test.ts.
 */

export type ScoreMethod = 'computed' | 'model'

export type Dimension = {
  name: string
  score: number
  weight: number
  method: ScoreMethod
  evidence: string
  /** True when there was nothing to compare against, so the score is a
   *  placeholder rather than a measurement. Excluded from the composite. */
  notApplicable?: boolean
}

export type VoiceScore = {
  dimensions: Dimension[]
  composite: number
  coldStart: boolean
  goldSetSize: number
}

/**
 * Fewer than five of the client's own posts and there is no usable gold set.
 * The same threshold CLAUDE.md uses for the cold-start case, in one place.
 */
export const GOLD_SET_MINIMUM = 5

const clamp01 = (n: number) => Math.min(1, Math.max(0, n))

export const words = (s: string) => s.trim().split(/\s+/).filter(Boolean)

/** Sentences, split on terminal punctuation and hard line breaks. LinkedIn
 *  posts use single-line paragraphs as sentences, so a newline ends one. */
export const sentences = (s: string) =>
  s
    .split(/(?<=[.!?])\s+|\n+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0)

/**
 * Emoji, counted by Unicode property rather than a hand-written range. The
 * ranges people write by hand miss skin-tone modifiers and ZWJ sequences and
 * then report zero on a post full of them.
 */
export const countEmoji = (s: string) => (s.match(/\p{Extended_Pictographic}/gu) ?? []).length

// ---------------------------------------------------------------------------
// 1. Banned structures
// ---------------------------------------------------------------------------

/**
 * The structural bans CLAUDE.md names, as patterns.
 *
 * A Voice Card's `banned_structures` is prose written for the model to read
 * ("Do not hedge every claim"), and prose is not matchable. But the bans
 * CLAUDE.md lists as the *kind of rule that belongs there* are structural and
 * therefore are matchable, and they are the ones a model routes around most
 * often. Those are checked here; the client's own prose rules are given to
 * the model dimension below, which is where a judgement call belongs.
 */
export const BANNED_PATTERNS: { name: string; pattern: RegExp }[] = [
  {
    // "Not X, but Y" in any form - CLAUDE.md bans it outright.
    name: 'not-x-but-y',
    pattern: /\bnot\s+(?:just\s+|only\s+|merely\s+)?[^.!?,;]{2,60},?\s+but\s+/giu,
  },
  {
    // "It's not about X. It's about Y." and the comma-spliced form of it.
    name: 'not-about-x-about-y',
    pattern: /\bnot\s+about\s+[^.!?]{2,60}[.!?,]\s*(?:it(?:'|\u2019)?s\s+)?about\s+/giu,
  },
  {
    name: 'hook-cliche',
    pattern:
      /\b(?:here(?:'|\u2019)?s\s+what\s+(?:no\s?one|nobody)\s+tells\s+you|let\s+me\s+be\s+honest\s+with\s+you|here(?:'|\u2019)?s\s+the\s+truth|unpopular\s+opinion|hot\s+take)\b/giu,
  },
  {
    // "5 lessons I learned", "3 things nobody told me" - a banned format.
    name: 'numbered-listicle',
    pattern:
      /\b(?:\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:lessons?|things?|mistakes?|reasons?|rules?|truths?|tips?)\s+(?:i|you|we|nobody|no\s?one|every)\b/giu,
  },
  {
    // Three or more one-word emphatic fragments in a row: "Simple. Clear. Done."
    // Written so the terminator is not consumed - an earlier version matched
    // the full stop AND the space, which left the next repetition with no
    // delimiter to start from, so it never fired on three in a row.
    name: 'stacked-fragments',
    pattern: /(?:\b[\p{L}]+[.!?]\s+){3,}/gu,
  },
]

export function scoreBannedStructures(post: string): Dimension {
  const hits: string[] = []

  for (const { name, pattern } of BANNED_PATTERNS) {
    const found = post.match(pattern)
    if (found) hits.push(`${name} \u00d7${found.length}: "${found[0].trim().slice(0, 48)}"`)
  }

  // Each distinct violated rule costs a third. Three different banned shapes
  // in one post is not a near miss, it is the wrong voice.
  return {
    name: 'banned-structures',
    score: clamp01(1 - hits.length / 3),
    weight: 0.25,
    method: 'computed',
    evidence: hits.length === 0 ? 'No structural ban matched.' : hits.join(' | '),
  }
}

// ---------------------------------------------------------------------------
// 2. Length
// ---------------------------------------------------------------------------

/**
 * The band the operator writes in, and the same one the post writer validates
 * against. Imported as numbers rather than from write.ts to keep this module
 * free of anything that touches the database.
 */
const MIN_WORDS = 80
const MAX_WORDS = 350

/** Parses "120-180 words", "around 150", "short" into a target band. Returns
 *  null when the field is unset or says nothing numeric - which it currently
 *  always is, because the Voice Card generator does not populate it yet. */
export function parseLengthPreference(pref: string | null | undefined): [number, number] | null {
  if (!pref) return null

  const range = pref.match(/(\d{2,4})\s*(?:-|to|\u2013)\s*(\d{2,4})/)
  if (range) return [Number(range[1]), Number(range[2])]

  const single = pref.match(/(\d{2,4})/)
  if (single) {
    const n = Number(single[1])
    return [Math.round(n * 0.8), Math.round(n * 1.2)]
  }

  return null
}

export function scoreLength(post: string, lengthPref: string | null | undefined): Dimension {
  const n = words(post).length
  const band = parseLengthPreference(lengthPref) ?? [MIN_WORDS, MAX_WORDS]
  const [lo, hi] = band
  const source = parseLengthPreference(lengthPref) ? 'the Voice Card preference' : 'the 80-350 band'

  if (n >= lo && n <= hi) {
    return {
      name: 'length',
      score: 1,
      weight: 0.1,
      method: 'computed',
      evidence: `${n} words, inside ${lo}-${hi} from ${source}.`,
    }
  }

  // Scored by how far outside, not pass/fail: 10 words over is not the same
  // failure as 300 over, and a rubric that cannot tell them apart is useless
  // for tuning the prompt.
  const overBy = n > hi ? n - hi : lo - n
  const span = hi - lo
  return {
    name: 'length',
    score: clamp01(1 - overBy / span),
    weight: 0.1,
    method: 'computed',
    evidence: `${n} words, outside ${lo}-${hi} from ${source} by ${overBy}.`,
  }
}

// ---------------------------------------------------------------------------
// 3. Emoji policy
// ---------------------------------------------------------------------------

export function scoreEmoji(post: string, policy: string | null | undefined): Dimension {
  const n = countEmoji(post)

  if (!policy) {
    return {
      name: 'emoji-policy',
      score: 1,
      weight: 0.05,
      method: 'computed',
      notApplicable: true,
      evidence: `${n} emoji found. No emoji policy is stored on this Voice Card, so there is nothing to check against.`,
    }
  }

  const p = policy.toLowerCase()
  const bansAll = /\b(none|never|no emoji|zero)\b/.test(p)
  const allowsSome = p.match(/(\d+)/)

  if (bansAll) {
    return {
      name: 'emoji-policy',
      score: n === 0 ? 1 : 0,
      weight: 0.05,
      method: 'computed',
      evidence:
        n === 0
          ? `Policy forbids emoji; none found.`
          : `Policy forbids emoji; ${n} found. A hard rule, so this is 0 rather than a deduction.`,
    }
  }

  if (allowsSome) {
    const cap = Number(allowsSome[1])
    return {
      name: 'emoji-policy',
      score: n <= cap ? 1 : clamp01(1 - (n - cap) / Math.max(1, cap)),
      weight: 0.05,
      method: 'computed',
      evidence: `Policy allows about ${cap}; ${n} found.`,
    }
  }

  return {
    name: 'emoji-policy',
    score: 1,
    weight: 0.05,
    method: 'computed',
    notApplicable: true,
    evidence: `${n} emoji found. Policy "${policy}" is not a rule this check can read.`,
  }
}

// ---------------------------------------------------------------------------
// 4. Sentence-length distribution
// ---------------------------------------------------------------------------

const mean = (xs: number[]) => (xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length)

const stdev = (xs: number[]) => {
  if (xs.length < 2) return 0
  const m = mean(xs)
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)))
}

/**
 * Rhythm, measured rather than described.
 *
 * The mean sentence length and the variation around it are what make writing
 * feel clipped or winding, and they are the two things a model drifts on
 * first. Compared against the gold set's own distribution, so the target is
 * this client's rhythm and not an average of LinkedIn.
 */
export function scoreSentenceRhythm(post: string, goldSet: string[]): Dimension {
  const postLengths = sentences(post).map((s) => words(s).length)
  const goldLengths = goldSet.flatMap((g) => sentences(g).map((s) => words(s).length))

  if (goldLengths.length < 5 || postLengths.length === 0) {
    return {
      name: 'sentence-rhythm',
      score: 1,
      weight: 0.25,
      method: 'computed',
      notApplicable: true,
      evidence: `Not enough gold-set text to build a distribution (${goldLengths.length} sentences).`,
    }
  }

  const pm = mean(postLengths)
  const gm = mean(goldLengths)
  const gsd = stdev(goldLengths) || 1
  const psd = stdev(postLengths)

  // How many of the gold set's own standard deviations the post's mean sits
  // away from the gold set's mean. Within one is indistinguishable; beyond
  // two is a different writer.
  const z = Math.abs(pm - gm) / gsd

  // The mean alone is not enough, and the first version of this scored a post
  // 1.000 that had one 48-word sentence and seven one-word fragments - its
  // mean matched the gold set exactly while reading nothing like it. So the
  // spread is compared too: a writer who alternates extremes has the same
  // average as one who is consistently medium, and they are not the same
  // writer. Measured as a ratio because spread scales with mean.
  const spreadRatio = psd / gsd
  const spreadOff = spreadRatio > 1 ? spreadRatio - 1 : 1 / Math.max(spreadRatio, 0.01) - 1

  const meanPart = clamp01(1 - Math.max(0, z - 1) / 2)

  // Spread needs enough sentences to mean anything. Under five it is noise:
  // three short sentences legitimately vary less than a whole gold set does,
  // and scoring them against its spread marks correct writing wrong. A real
  // post is 80-350 words and clears this easily; an excerpt does not.
  const spreadMeasurable = postLengths.length >= 5
  const spreadPart = spreadMeasurable ? clamp01(1 - Math.max(0, spreadOff - 0.5) / 1.5) : null

  return {
    name: 'sentence-rhythm',
    // Both halves must hold. Averaged rather than multiplied so one bad half
    // costs about half the dimension instead of all of it.
    score: spreadPart === null ? meanPart : (meanPart + spreadPart) / 2,
    weight: 0.25,
    method: 'computed',
    evidence:
      `Post mean ${pm.toFixed(1)} \u00b1 ${psd.toFixed(1)} words/sentence over ${postLengths.length} sentences; ` +
      `gold set ${gm.toFixed(1)} \u00b1 ${gsd.toFixed(1)} over ${goldLengths.length}. ` +
      `Mean ${z.toFixed(2)} deviations apart (${meanPart.toFixed(2)}); ` +
      (spreadPart === null
        ? `spread not measured, only ${postLengths.length} sentences.`
        : `spread \u00d7${spreadRatio.toFixed(2)} (${spreadPart.toFixed(2)}).`),
  }
}

// ---------------------------------------------------------------------------
// 5. Characteristic vocabulary
// ---------------------------------------------------------------------------

/** Words common enough in any English text that their presence says nothing
 *  about whose voice it is. Kept short on purpose: a long stop list starts
 *  removing the domain words that carry the signal. */
const STOP = new Set(
  (
    'the a an and or but if then than that this these those i you he she it we they me my your our ' +
    'is are was were be been being do does did done have has had having will would can could should ' +
    'of to in on at by for with from as about into over after before so not no yes just very really ' +
    'what which who whom when where why how all any both each few more most other some such only own ' +
    'same too also get got make made go going there here out up down off again once'
  ).split(/\s+/)
)

const normalise = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP.has(w))

/**
 * Does the post reach for the words this client actually reaches for?
 *
 * The gold set's distinctive vocabulary is the words that appear in more than
 * one of their posts - a word used once is a topic, a word used across posts
 * is a habit. Measured as the share of those habits that show up here.
 */
export function scoreVocabulary(post: string, goldSet: string[]): Dimension {
  if (goldSet.length < 2) {
    return {
      name: 'characteristic-vocabulary',
      score: 1,
      weight: 0.1,
      method: 'computed',
      notApplicable: true,
      evidence: `Needs at least two gold-set posts to tell a habit from a topic; got ${goldSet.length}.`,
    }
  }

  const docCount = new Map<string, number>()
  for (const g of goldSet) {
    for (const w of new Set(normalise(g))) docCount.set(w, (docCount.get(w) ?? 0) + 1)
  }

  const characteristic = [...docCount.entries()]
    .filter(([, c]) => c >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 40)
    .map(([w]) => w)

  if (characteristic.length === 0) {
    return {
      name: 'characteristic-vocabulary',
      score: 1,
      weight: 0.1,
      method: 'computed',
      notApplicable: true,
      evidence: 'No word appears in more than one gold-set post.',
    }
  }

  const inPost = new Set(normalise(post))
  const hit = characteristic.filter((w) => inPost.has(w))

  // A post is one post and cannot contain forty habits. Half of them is a
  // strong match, so the share is scaled against 0.5 and capped.
  return {
    name: 'characteristic-vocabulary',
    score: clamp01(hit.length / characteristic.length / 0.5),
    weight: 0.1,
    method: 'computed',
    evidence:
      `${hit.length} of ${characteristic.length} characteristic words present` +
      (hit.length > 0 ? `: ${hit.slice(0, 8).join(', ')}` : '') +
      '.',
  }
}

// ---------------------------------------------------------------------------
// The composite
// ---------------------------------------------------------------------------

/**
 * Every computed dimension. The sixth - the model's rubric judgement - is
 * added by the caller, which is the only part that needs a network.
 */
export function computedDimensions({
  post,
  goldSet,
  lengthPref,
  emojiPolicy,
}: {
  post: string
  goldSet: string[]
  lengthPref?: string | null
  emojiPolicy?: string | null
}): Dimension[] {
  return [
    scoreBannedStructures(post),
    scoreSentenceRhythm(post, goldSet),
    scoreVocabulary(post, goldSet),
    scoreLength(post, lengthPref),
    scoreEmoji(post, emojiPolicy),
  ]
}

/**
 * The weighted mean, over the dimensions that actually measured something.
 *
 * A dimension marked notApplicable is dropped and its weight redistributed,
 * rather than scored 1 and counted. Counting it would quietly inflate the
 * composite of exactly the clients the score is least meaningful for - the
 * cold-start ones, where four dimensions have nothing to compare against.
 */
export function composite(dimensions: Dimension[]): number {
  const counted = dimensions.filter((d) => !d.notApplicable)
  const totalWeight = counted.reduce((a, d) => a + d.weight, 0)

  if (totalWeight === 0) return 0

  const weighted = counted.reduce((a, d) => a + d.score * d.weight, 0) / totalWeight
  return Math.round(clamp01(weighted) * 1000) / 1000
}

/**
 * Which model may judge this post.
 *
 * prompts/voice-score.md requires the scorer to be the model that did not
 * write the draft, because a model grading its own output is a weak check.
 * Exported so the rule is one function with one test, rather than an `if` in
 * a route that someone later inverts.
 */
export function scorerFor(writtenBy: 'claude' | 'openai' | null): 'claude' | 'openai' {
  return writtenBy === 'claude' ? 'openai' : 'claude'
}

/** Fewer than five of the client's own posts: the gold set cannot carry a
 *  style signal, so the composite is direction, not match. */
export const isColdStart = (goldSetSize: number) => goldSetSize < GOLD_SET_MINIMUM
