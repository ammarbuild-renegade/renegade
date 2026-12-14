import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { InsightItem } from '@/lib/vault/extract'
import { filterInsights } from '@/lib/vault/filter'

const transcript = readFileSync(
  new URL('../fixtures/interview-cleaned.txt', import.meta.url),
  'utf8'
)
  .split(/\r?\n/)
  .filter((line) => !line.startsWith('#'))
  .join('\n')
const response = JSON.parse(
  readFileSync(new URL('../fixtures/extraction-response.json', import.meta.url), 'utf8')
) as { items: InsightItem[] }
const clientSpeaker = 'Morgan Reyes'

describe('filterInsights', () => {
  it('keeps all 15 items from the recorded model response as a clean baseline', () => {
    const result = filterInsights({
      items: response.items,
      transcript,
      clientSpeaker,
    })

    expect(result.items).toEqual(response.items)
    expect(result.counts).toEqual({ kept: 15, noQuote: 0, wrongSpeaker: 0, notVerbatim: 0 })
  })

  it('drops a blank quote, an operator quote, and a quote with one changed word', () => {
    const valid = response.items[0]
    const firstWord = valid.quote.match(/[\p{L}\p{N}]+/u)?.[0]
    if (!firstWord) throw new Error('The recorded fixture needs a word to alter in the test.')
    const negativeCases = [
      { ...valid, quote: ' \n  ' } as InsightItem,
      { ...valid, speaker: 'Dana Whitfield' },
      {
        ...valid,
        speaker: clientSpeaker,
        quote:
          'seeking companies that share the same values as you, like, the hidden purpose in seeking',
      },
      { ...valid, quote: valid.quote.replace(firstWord, `${firstWord}-changed`) },
    ]
    const result = filterInsights({
      items: [...response.items, ...negativeCases],
      transcript,
      clientSpeaker,
    })

    expect(result.items).toEqual(response.items)
    expect(result.counts).toEqual({ kept: 15, noQuote: 1, wrongSpeaker: 1, notVerbatim: 2 })
  })
})
