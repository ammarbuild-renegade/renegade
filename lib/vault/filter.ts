import { normalizeForComparison, type InsightItem } from './extract'

/**
 * Section 4.3 — pure filters between extraction and writing to the vault.
 *
 * This is the seam between extraction (4.1–4.2) and the vault. Keeping it
 * pure lets the filters be tested against a fixed response without a model call.
 *
 * Three filters, in this order, each for a specific failure:
 *
 *   1. no quote        -> the model inferred it. Drop it. post_sources is the
 *                         traceability claim, and an unquoted item breaks the
 *                         chain one step before anyone looks.
 *   2. wrong speaker   -> the operator's own words. Dropping these is the
 *                         difference between "the client believes X" and "the
 *                         interviewer suggested X and got a yes".
 *   3. quote not found -> the model tidied it. A quote that cannot be found
 *                         in the transcript with ctrl-F is not a quote.
 *
 * Filter 3 needs tolerance: collapse whitespace and casefold on both sides
 * before comparing, or every quote fails on a line break. `dedupe` in
 * ./extract.ts normalises the same way — reuse that rule rather than writing
 * a second one.
 *
 * Count what each filter drops and return the counts. A run where fifteen of
 * forty items failed the verbatim check is a prompt problem, and the number is
 * how anyone finds out; a silent shortfall just looks like a quiet interview.
 *
 * Writing to the vault: `pov_items` now has `transcript_id` (migration 0006),
 * so set that rather than `source_id` — a transcript is not a source_document
 * and the constraint `pov_items_one_origin` will reject a row that sets both.
 * Insert the survivors in one call, then set `processed_at` and `item_count`
 * on the transcript. Not before: rule 5.
 */
export type FilterCounts = {
  kept: number
  noQuote: number
  wrongSpeaker: number
  notVerbatim: number
}

export type FilterInput = {
  items: InsightItem[]
  transcript: string
  /** The speaker label the client appears under, as the transcript writes it. */
  clientSpeaker: string
}

export function filterInsights(input: FilterInput): {
  items: InsightItem[]
  counts: FilterCounts
} {
  const clientSpeaker = normalizeForComparison(input.clientSpeaker)
  const clientTurns = input.transcript
    .split(/\r?\n(?:[ \t]*\r?\n)+/)
    .filter((turn) => normalizeForComparison(turn).startsWith(clientSpeaker + ':'))
    .map(normalizeForComparison)
    .join('\n')
  const counts: FilterCounts = {
    kept: 0,
    noQuote: 0,
    wrongSpeaker: 0,
    notVerbatim: 0,
  }
  const items: InsightItem[] = []

  for (const item of input.items) {
    if (typeof item.quote !== 'string' || item.quote.trim().length === 0) {
      counts.noQuote += 1
      continue
    }

    if (normalizeForComparison(item.speaker) !== clientSpeaker) {
      counts.wrongSpeaker += 1
      continue
    }

    if (!clientTurns.includes(normalizeForComparison(item.quote))) {
      counts.notVerbatim += 1
      continue
    }

    items.push(item)
  }

  counts.kept = items.length
  return { items, counts }
}
