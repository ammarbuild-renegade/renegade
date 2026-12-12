import type { InsightItem } from './extract'

/**
 * Section 4.3 — NOT YET BUILT. Owner: Asad Imran.
 *
 * This is the seam between extraction (4.1–4.2, done) and the vault. It is a
 * stub on purpose: the signature is fixed so the ingest route in 3.2 can be
 * written against it, and the body throws so that nothing can accidentally
 * save unfiltered model output in the meantime. A loud failure during
 * development is the safe one here — the unsafe one is a vault quietly full
 * of quotes nobody checked.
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
  throw new Error(
    `filterInsights is not implemented yet (Phase 4 section 4.3). ` +
      `${input.items.length} items were extracted and none can be saved until ` +
      `the three filters exist.`
  )
}
