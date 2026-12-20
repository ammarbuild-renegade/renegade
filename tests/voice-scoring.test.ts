import { describe, expect, it } from 'vitest'
import {
  BANNED_PATTERNS,
  composite,
  computedDimensions,
  countEmoji,
  isColdStart,
  parseLengthPreference,
  scoreBannedStructures,
  scoreEmoji,
  scoreLength,
  scoreSentenceRhythm,
  scoreVocabulary,
  scorerFor,
  sentences,
  words,
} from '@/lib/scoring/voice'

/**
 * Feature 13. These exist because a rubric nobody tested is a number nobody
 * can defend, and the jury asked specifically how voice match is evaluated.
 *
 * The test that matters is the last one: the rubric has to score a matching
 * post above a mismatched one. Everything above it checks a single dimension
 * in isolation so that, when the composite is wrong, it is clear which part.
 */

// A short, clipped, concrete voice with a few habits: "retainer", "client",
// "price". Written here rather than read from the database so the suite stays
// model-free and network-free, the way CI runs it.
const GOLD = [
  'I raised my retainer twice last year. Both times the client said yes. The second time they asked why I had waited.',
  'A retainer is not a discount. It is a commitment. Price it like one and the client treats it like one.',
  'Most agencies price the deliverable. I price the retainer against the outcome. The client pays for the outcome.',
  'I lost a client last month. Good. They wanted hours, I sell judgement, and we both knew it by week three.',
  'Every retainer I have ever signed started as a conversation about price and ended as one about trust.',
]

describe('text helpers', () => {
  it('counts words and sentences the way the rubric needs', () => {
    expect(words('one two three').length).toBe(3)
    expect(sentences('One. Two! Three?').length).toBe(3)
  })

  it('treats a hard line break as a sentence end, because LinkedIn posts do', () => {
    expect(sentences('A line\nAnother line\n\nA third').length).toBe(3)
  })

  it('counts emoji including skin tones and ZWJ sequences', () => {
    // A hand-written range misses these and then reports zero.
    expect(countEmoji('clean text')).toBe(0)
    expect(countEmoji('nice work \u{1F44D}\u{1F3FD}')).toBeGreaterThan(0)
    expect(countEmoji('\u{1F468}\u200D\u{1F4BB} shipping')).toBeGreaterThan(0)
  })
})

describe('banned structures', () => {
  it('catches "Not X, but Y", which CLAUDE.md bans outright', () => {
    const d = scoreBannedStructures('This is not a pricing problem, but a positioning one.')
    expect(d.score).toBeLessThan(1)
    expect(d.evidence).toContain('not-x-but-y')
  })

  it('catches the same shape split across a full stop', () => {
    const d = scoreBannedStructures("It's not about the price. It's about what the price says.")
    expect(d.score).toBeLessThan(1)
  })

  it('catches named hook cliches', () => {
    expect(
      scoreBannedStructures("Here's what nobody tells you about retainers.").score
    ).toBeLessThan(1)
    expect(
      scoreBannedStructures('Unpopular opinion: retainers are underpriced.').score
    ).toBeLessThan(1)
  })

  it('catches the numbered listicle format', () => {
    expect(scoreBannedStructures('5 lessons I learned raising my rates.').score).toBeLessThan(1)
    expect(scoreBannedStructures('Three things nobody told me about pricing.').score).toBeLessThan(
      1
    )
  })

  it('scores a clean post 1 and does not fire on ordinary prose', () => {
    const clean = scoreBannedStructures(GOLD.join('\n\n'))
    expect(clean.score).toBe(1)
    expect(clean.evidence).toBe('No structural ban matched.')
  })

  it('costs more for more distinct violations', () => {
    const one = scoreBannedStructures('Not a cost, but an investment.')
    const two = scoreBannedStructures(
      "Here's the truth. Not a cost, but an investment. 5 lessons I learned."
    )
    expect(two.score).toBeLessThan(one.score)
  })

  it('has a pattern for every ban it claims to cover', () => {
    expect(BANNED_PATTERNS.map((p) => p.name)).toEqual([
      'not-x-but-y',
      'not-about-x-about-y',
      'hook-cliche',
      'numbered-listicle',
      'stacked-fragments',
    ])
  })
})

describe('length', () => {
  it('reads a range, a single number, and gives up on prose', () => {
    expect(parseLengthPreference('120-180 words')).toEqual([120, 180])
    expect(parseLengthPreference('around 150')).toEqual([120, 180])
    expect(parseLengthPreference('short and punchy')).toBeNull()
    expect(parseLengthPreference(null)).toBeNull()
  })

  it('falls back to the 80-350 band the post writer validates against', () => {
    const d = scoreLength(Array(120).fill('word').join(' '), null)
    expect(d.score).toBe(1)
    expect(d.evidence).toContain('80-350')
  })

  it('scores by how far outside, not pass or fail', () => {
    const slightly = scoreLength(Array(360).fill('word').join(' '), null)
    const wildly = scoreLength(Array(700).fill('word').join(' '), null)
    expect(slightly.score).toBeLessThan(1)
    expect(wildly.score).toBeLessThan(slightly.score)
  })
})

describe('emoji policy', () => {
  it('is not applicable when no policy is stored, which is every card today', () => {
    const d = scoreEmoji('text \u{1F680}', null)
    expect(d.notApplicable).toBe(true)
    expect(d.evidence).toContain('1 emoji')
  })

  it('treats a total ban as a hard rule, scored 0 not deducted', () => {
    expect(scoreEmoji('clean', 'none').score).toBe(1)
    expect(scoreEmoji('one \u{1F680}', 'none').score).toBe(0)
  })

  it('allows a cap and deducts past it', () => {
    expect(scoreEmoji('a \u{1F680} b \u{1F680}', 'at most 2').score).toBe(1)
    expect(scoreEmoji('\u{1F680}\u{1F680}\u{1F680}\u{1F680}', 'at most 2').score).toBeLessThan(1)
  })
})

describe('sentence rhythm', () => {
  it('scores a post with the gold set rhythm near 1', () => {
    const d = scoreSentenceRhythm(
      'I raised my price. The client said yes. I should have done it sooner.',
      GOLD
    )
    expect(d.score).toBeGreaterThan(0.8)
  })

  it('penalises a post that winds where the gold set is clipped', () => {
    const winding =
      'Having considered the various structural approaches to retainer pricing over an extended period, ' +
      'it became increasingly apparent that the conventional methodology, which many practitioners in ' +
      'this field continue to employ without sufficient scrutiny, fails to account adequately for the ' +
      'underlying value proposition that the engagement is fundamentally intended to deliver.'
    const d = scoreSentenceRhythm(winding, GOLD)
    expect(d.score).toBeLessThan(0.5)
    expect(d.evidence).toContain('deviations apart')
  })

  it('is not applicable without enough gold-set text to build a distribution', () => {
    expect(scoreSentenceRhythm('Anything.', ['One short post.']).notApplicable).toBe(true)
  })

  /**
   * Regression. The first version of this scored the post below 1.000 - sorry,
   * exactly 1.000 - because its mean matched the gold set. One 48-word
   * sentence and seven one-word fragments average out to the same number as
   * consistently medium sentences, and average out to nothing like the same
   * writing. The spread is why the mean cannot be trusted alone.
   */
  it('is not fooled by a post that hits the mean by alternating extremes', () => {
    const gamed =
      'Having spent considerable time reflecting upon the multifaceted dynamics that characterise ' +
      'contemporary professional service engagements, one is drawn inexorably toward a conclusion ' +
      'that conventional fee structures inadequately capture the value exchange in question. ' +
      'Simple. Clear. Done. Obvious. Really. Always.'

    const d = scoreSentenceRhythm(gamed, GOLD)
    expect(d.evidence).toMatch(/spread \u00d7/)
    expect(d.score).toBeLessThan(0.75)
  })

  it('does not punish a short post for a spread it cannot have', () => {
    // Three sentences legitimately vary less than a whole gold set. Scoring
    // them against its spread would mark correct writing wrong.
    const d = scoreSentenceRhythm(
      'I raised my price. The client said yes. I waited too long.',
      GOLD
    )
    expect(d.evidence).toContain('spread not measured')
    expect(d.score).toBeGreaterThan(0.8)
  })
})

describe('characteristic vocabulary', () => {
  it('rewards reaching for the words the client reaches for', () => {
    const d = scoreVocabulary('The retainer is the price of the client relationship.', GOLD)
    expect(d.score).toBeGreaterThan(0)
    expect(d.evidence).toMatch(/characteristic words present/)
  })

  it('scores a post with none of them at zero', () => {
    const d = scoreVocabulary('Quantum entanglement bewilders undergraduate physicists.', GOLD)
    expect(d.score).toBe(0)
  })

  it('needs two posts to tell a habit from a topic', () => {
    expect(scoreVocabulary('anything', ['just one']).notApplicable).toBe(true)
  })
})

describe('the composite', () => {
  it('drops a not-applicable dimension and redistributes its weight', () => {
    const withNa = composite([
      { name: 'a', score: 0.5, weight: 0.5, method: 'computed', evidence: '' },
      { name: 'b', score: 1, weight: 0.5, method: 'computed', evidence: '', notApplicable: true },
    ])
    // 0.5 alone, not (0.5 + 1) / 2 - counting the placeholder would inflate
    // exactly the cold-start clients the score is least meaningful for.
    expect(withNa).toBe(0.5)
  })

  it('returns 0 rather than NaN when nothing measured anything', () => {
    expect(
      composite([
        { name: 'a', score: 1, weight: 0.5, method: 'computed', evidence: '', notApplicable: true },
      ])
    ).toBe(0)
  })

  it('stays within 0 and 1 and rounds to three places', () => {
    const c = composite([
      { name: 'a', score: 1, weight: 0.3, method: 'computed', evidence: '' },
      { name: 'b', score: 0, weight: 0.7, method: 'computed', evidence: '' },
    ])
    expect(c).toBe(0.3)
  })
})

describe('the cross-model rule', () => {
  it('never lets a model score its own draft', () => {
    expect(scorerFor('claude')).toBe('openai')
    expect(scorerFor('openai')).toBe('claude')
  })

  it('picks a scorer even when the writer is unknown', () => {
    expect(['claude', 'openai']).toContain(scorerFor(null))
  })
})

describe('cold start', () => {
  it('is below five of the client own posts, the CLAUDE.md threshold', () => {
    expect(isColdStart(4)).toBe(true)
    expect(isColdStart(5)).toBe(false)
  })
})

/**
 * The one that matters. If a matching post does not outscore a mismatched one
 * by a clear margin, the rubric measures nothing and every test above is
 * checking the internals of a broken instrument.
 */
describe('discrimination', () => {
  const onVoice =
    'I raised my retainer again this quarter. The client did not blink. ' +
    'Price is a signal before it is a number, and the client reads the signal first. ' +
    'I used to discount to win work. Now I price to keep it. ' +
    'The retainer that nearly lost me a client is the one that kept them for three years.'

  const offVoice =
    "Here's what nobody tells you about pricing. It's not about the number, it's about the value. " +
    'Having spent considerable time reflecting upon the multifaceted dynamics that characterise ' +
    'contemporary professional service engagements, one is drawn inexorably toward the conclusion ' +
    'that conventional fee structures inadequately capture the holistic nature of the value exchange. ' +
    '5 lessons I learned. Simple. Clear. Done. \u{1F680}\u{1F680}\u{1F680}'

  const score = (post: string) =>
    composite(computedDimensions({ post, goldSet: GOLD, lengthPref: null, emojiPolicy: 'none' }))

  it('scores the on-voice post well above the off-voice one', () => {
    const good = score(onVoice)
    const bad = score(offVoice)

    expect(good).toBeGreaterThan(bad + 0.3)
    expect(good).toBeGreaterThan(0.6)
    expect(bad).toBeLessThan(0.5)
  })

  it('returns every computed dimension with its evidence, never a bare number', () => {
    const dims = computedDimensions({ post: onVoice, goldSet: GOLD })
    expect(dims.map((d) => d.name)).toEqual([
      'banned-structures',
      'sentence-rhythm',
      'characteristic-vocabulary',
      'length',
      'emoji-policy',
    ])
    for (const d of dims) {
      expect(d.evidence.length).toBeGreaterThan(0)
      expect(d.method).toBe('computed')
      expect(d.score).toBeGreaterThanOrEqual(0)
      expect(d.score).toBeLessThanOrEqual(1)
    }
  })
})
