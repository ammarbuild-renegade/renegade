import { z } from 'zod'
import { generateStructured, type Provider } from '@/lib/ai/provider'
import { loadPrompt } from '@/lib/brand/generate'

/**
 * Insight extraction, up to the point where the model has answered.
 *
 * Sections 4.1 and 4.2 of the Phase 4 guide. This file loads the prompt,
 * splits a long transcript, calls the model and validates the shape. It
 * deliberately stops there: nothing here filters an item and nothing here
 * writes to the database.
 *
 * The filtering and the insert are section 4.3 and live in `./filter.ts`.
 * They are kept apart because they are a different kind of code with a
 * different kind of test - these functions cost a model call to exercise and
 * those are pure functions over a recorded response. Merging them would mean
 * every test of a filter burns credit, and a filter nobody can afford to test
 * is a filter that quietly stops working.
 */

/** Same reasoning as BRAND_PROVIDER in lib/brand/generate.ts. */
const EXTRACTION_PROVIDER: Provider = process.env.BRAND_PROVIDER === 'claude' ? 'claude' : 'openai'

export const InsightItem = z.object({
  text: z.string().trim().min(1).max(2000),
  type: z.enum(['story', 'number', 'opinion', 'belief', 'objection', 'change']),
  quote: z.string().trim().min(1).max(4000),
  speaker: z.string().trim().max(200),
})
export type InsightItem = z.infer<typeof InsightItem>

const Extraction = z.object({ items: z.array(InsightItem) })

/**
 * Where to split, and how much to repeat across the seam.
 *
 * Measured in words because that is what the chunking rule is about - the
 * model's own limit is tokens, but a word count is the thing a person can
 * check against a transcript. 8,000 words is roughly 10,000 tokens of input,
 * which leaves the whole output budget for items.
 *
 * The overlap exists so an insight that straddles a boundary is seen whole by
 * at least one chunk. It is why `dedupe` below is not optional: overlap
 * guarantees duplicates, by design.
 */
const MAX_WORDS_PER_CHUNK = 8000
const OVERLAP_TURNS = 2

/**
 * Reasoning tokens count toward this; they are not on top of it.
 *
 * Phase 3 set 4,000 here and the interview brief returned an empty body - the
 * model spent the entire budget thinking. This is the largest input in the
 * project and a chunk can legitimately yield fifty items, each with a quote,
 * so the number is generous on purpose. generateStructured turns a truncated
 * response into a specific error rather than "invalid JSON", so if this is
 * still too small you will be told which problem you have.
 */
const MAX_TOKENS = 16000

/**
 * Splits a transcript into chunks on speaker-turn boundaries.
 *
 * Never mid-turn. A turn cut in half gives both chunks an incomplete thought
 * and the model will either drop it or invent the missing end, and inventing
 * the missing end is how a quote stops being verbatim.
 *
 * A "turn" is a line starting with a speaker label, which is what
 * lib/transcripts/parse.ts produces from a .vtt.
 *
 * Two inputs do not have labels and both have to work anyway: a plain .txt
 * transcript, and a .docx with no speakers marked. Those produce one enormous
 * turn, which the packing loop below would emit whole - so any turn that is
 * itself over budget is cut on word count first. That cut is mid-speech by
 * definition, which is the thing this function exists to avoid; it is the
 * least-bad option when the alternative is a single chunk of forty thousand
 * words that no model will read to the end.
 */
export function splitIntoChunks(transcript: string): string[] {
  const words = (s: string) => s.split(/\s+/).filter(Boolean).length
  if (words(transcript) <= MAX_WORDS_PER_CHUNK) return [transcript]

  const lines = transcript.split('\n')
  const isTurn = (l: string) => /^\s*[^\s:][^:]{0,60}:\s/.test(l)

  // Group lines into turns. Anything before the first label joins the first.
  const grouped: string[] = []
  for (const line of lines) {
    if (grouped.length === 0 || isTurn(line)) grouped.push(line)
    else grouped[grouped.length - 1] += '\n' + line
  }

  // Break up any turn that is on its own larger than a whole chunk.
  const turns: string[] = []
  for (const turn of grouped) {
    if (words(turn) <= MAX_WORDS_PER_CHUNK) {
      turns.push(turn)
      continue
    }
    const tokens = turn.split(/\s+/).filter(Boolean)
    for (let i = 0; i < tokens.length; i += MAX_WORDS_PER_CHUNK) {
      turns.push(tokens.slice(i, i + MAX_WORDS_PER_CHUNK).join(' '))
    }
  }

  const chunks: string[] = []
  let current: string[] = []
  let count = 0

  for (const turn of turns) {
    const w = words(turn)

    if (count + w > MAX_WORDS_PER_CHUNK && current.length > 0) {
      chunks.push(current.join('\n'))
      // Carry the tail of the chunk we just closed into the next one.
      current = current.slice(-OVERLAP_TURNS)
      count = current.reduce((n, t) => n + words(t), 0)
    }

    current.push(turn)
    count += w
  }

  if (current.length > 0) chunks.push(current.join('\n'))
  return chunks
}

/**
 * Removes items the overlap produced twice.
 *
 * Keyed on the quote, not the text: two chunks seeing the same moment produce
 * the same words from the transcript but will phrase the summary differently,
 * so `text` would let both through. Whitespace and case are normalised for
 * the same reason the verbatim check in 4.3 normalises them - a quote
 * re-wrapped across a line break is the same quote.
 */
export function normalizeForComparison(value: string): string {
  return value.replace(/\s+/g, ' ').trim().toLowerCase()
}

export function dedupe(items: InsightItem[]): InsightItem[] {
  const seen = new Set<string>()
  const out: InsightItem[] = []

  for (const item of items) {
    const key = normalizeForComparison(item.quote)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(item)
  }

  return out
}

export type ExtractionResult = {
  items: InsightItem[]
  chunks: number
  /** Items dropped as duplicates across the overlap. Expected to be small. */
  duplicates: number
}

/**
 * Transcript in, candidate items out.
 *
 * Nothing is saved and nothing is filtered. The caller - section 4.3 - decides
 * which of these survive and writes them, which keeps rule 5 intact: a failed
 * call here leaves no partial record anywhere, because this function cannot
 * write one.
 *
 * Chunks run in sequence rather than in parallel. They are large calls and
 * firing four at once is the reliable way to meet a rate limit, which would
 * fail the whole extraction to save perhaps a minute on a job the operator is
 * not watching anyway.
 */
export async function extractInsights(transcript: string): Promise<ExtractionResult> {
  const system = await loadPrompt('insight-extraction')
  const chunks = splitIntoChunks(transcript)
  const all: InsightItem[] = []

  for (const chunk of chunks) {
    const { data } = await generateStructured(
      EXTRACTION_PROVIDER,
      {
        system,
        prompt: chunk,
        // The task is judgement about what counts as an insight and careful
        // copying of quotes. Both reward depth.
        effort: 'high',
        maxTokens: MAX_TOKENS,
      },
      Extraction
    )

    all.push(...data.items)
  }

  const items = dedupe(all)

  return { items, chunks: chunks.length, duplicates: all.length - items.length }
}
