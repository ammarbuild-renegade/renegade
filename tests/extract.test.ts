import { describe, it, expect } from 'vitest'
import { splitIntoChunks, dedupe, type InsightItem } from '@/lib/vault/extract'
import { countWords } from '@/lib/posts/write'

/**
 * The parts of extraction and writing that are decidable without a model.
 *
 * Everything here is a pure function, so these tests cost nothing to run and
 * can go in CI the day the suite is allowed to. That is deliberate: the model
 * calls around them are expensive and non-deterministic, and leaving chunking
 * untested because "extraction needs a transcript" is how a boundary bug
 * reaches a real interview.
 */

const turns = (n: number, wordsEach: number) =>
  Array.from(
    { length: n },
    (_, i) => `Speaker ${i % 2 === 0 ? 'A' : 'B'}: ${'word '.repeat(wordsEach).trim()}`
  ).join('\n')

const item = (quote: string, text = 'An insight.'): InsightItem => ({
  text,
  type: 'opinion',
  quote,
  speaker: 'Client',
})

describe('splitIntoChunks', () => {
  it('leaves a short transcript in one piece', () => {
    const t = turns(10, 20)
    expect(splitIntoChunks(t)).toEqual([t])
  })

  it('splits a long transcript into several chunks', () => {
    // 60 turns x 400 words = 24,000 words, well past the 8,000 limit.
    const chunks = splitIntoChunks(turns(60, 400))
    expect(chunks.length).toBeGreaterThan(2)
  })

  it('never cuts in the middle of a speaker turn', () => {
    const chunks = splitIntoChunks(turns(60, 400))

    // Every line of every chunk still begins with a speaker label. A turn cut
    // in half would leave one chunk starting mid-sentence - and the model
    // would either drop that thought or invent its missing end, which is how
    // a quote stops being verbatim.
    for (const chunk of chunks) {
      for (const line of chunk.split('\n')) {
        expect(line).toMatch(/^Speaker [AB]: /)
      }
    }
  })

  it('repeats turns across the seam so nothing is lost at a boundary', () => {
    const chunks = splitIntoChunks(turns(60, 400))

    for (let i = 1; i < chunks.length; i++) {
      const previousTail = chunks[i - 1].split('\n').slice(-2)
      const nextHead = chunks[i].split('\n').slice(0, 2)
      expect(nextHead).toEqual(previousTail)
    }
  })

  it('still chunks text with no speaker labels', () => {
    // Worse input - a .txt transcript with no labels - but the alternative is
    // handing the model one chunk of forty thousand words.
    const plain = 'word '.repeat(30000)
    expect(splitIntoChunks(plain).length).toBeGreaterThan(1)
  })
})

describe('dedupe', () => {
  it('drops the second copy of a quote the overlap produced twice', () => {
    const items = [item('we went from 11 to 60 a month'), item('we went from 11 to 60 a month')]
    expect(dedupe(items)).toHaveLength(1)
  })

  it('treats a re-wrapped quote as the same quote', () => {
    // The overlap means two chunks see the same moment. They will phrase the
    // summary differently and may wrap the quote differently, so comparing on
    // raw text would let both through.
    const items = [
      item('we went from 11\nto 60 a month', 'Grew inbound conversations.'),
      item('We went from 11 to 60 a month', 'Inbound went up after the change.'),
    ]
    expect(dedupe(items)).toHaveLength(1)
  })

  it('keeps genuinely different quotes', () => {
    expect(dedupe([item('first thing said'), item('second thing said')])).toHaveLength(2)
  })

  it('keeps the first occurrence, not the last', () => {
    const [kept] = dedupe([item('same quote', 'first'), item('same quote', 'second')])
    expect(kept.text).toBe('first')
  })
})

describe('countWords', () => {
  it('counts words, not characters', () => {
    expect(countWords('one two three')).toBe(3)
  })

  it('is not fooled by the blank lines LinkedIn posts are full of', () => {
    // Posts arrive with double and triple line breaks between every line.
    // Counting on a naive split would put a 90-word post over 350.
    expect(countWords('one\n\n\ntwo   three\n\nfour')).toBe(4)
  })

  it('counts an empty post as zero rather than one', () => {
    expect(countWords('   \n\n  ')).toBe(0)
  })
})
