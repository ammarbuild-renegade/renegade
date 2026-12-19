import type { SupabaseClient } from '@supabase/supabase-js'
import { extractInsights } from '@/lib/vault/extract'
import { filterInsights } from '@/lib/vault/filter'

/**
 * Turning a stored transcript into vault items.
 *
 * This lived inside the upload route (section 3.2) while the route was its
 * only caller. The interview screen's "Process again" button is the second
 * caller, so it moves here rather than being copied - two copies of the
 * extract-filter-insert-mark sequence would drift, and the order is the
 * whole point.
 */

/**
 * Extract, filter, write to the vault, then mark the transcript processed.
 * In that order, and the mark comes last: a transcript marked processed
 * with no vault items is a lie the operator finds out about three days
 * later.
 *
 * Throws on any failure and leaves processed_at null, which is the retry
 * state the interview screen shows. Callers decide how to report it; this
 * function only refuses to record a success that did not happen.
 */
export async function processTranscript(
  supabase: SupabaseClient,
  {
    transcriptId,
    clientId,
    clientSpeaker,
    content,
  }: { transcriptId: string; clientId: string; clientSpeaker: string; content: string }
) {
  const { items } = await extractInsights(content)

  const { items: kept, counts } = filterInsights({
    items,
    transcript: content,
    clientSpeaker,
  })

  // A run where many items fail the verbatim check is a prompt problem.
  // The counts are how anyone finds out, so they are logged, not swallowed.
  console.log('[transcripts] kept', counts.kept, 'of', items.length, counts)

  // Nothing survived out of something extracted. The upload route already
  // checked that `clientSpeaker` is a label in this file, so this is not the
  // mismatch it used to be - but it is still the one outcome that must not be
  // recorded as a success. Throwing leaves processed_at null, which is the
  // retry state, instead of marking the transcript done with item_count 0 and
  // leaving the operator to read it as a quiet interview.
  if (items.length > 0 && kept.length === 0) {
    throw new Error(
      `All ${items.length} extracted items were discarded for "${clientSpeaker}" ` +
        `(${JSON.stringify(counts)}). Transcript left unprocessed for a retry.`
    )
  }

  if (kept.length > 0) {
    // Processing the same transcript twice must replace its items, not add a
    // second set. It did add: one transcript came out of two runs holding 34
    // items while item_count recorded 19, because the insert never cleared
    // what was there and only the count was overwritten. The operator sees a
    // vault of near-duplicates and a number that disagrees with it.
    //
    // Deleted here rather than at the top of the function, and only once
    // extraction has produced something worth keeping: a model call that fails
    // or returns nothing must leave the existing vault alone. Wiping first
    // would mean a bad run costs the operator the good items from the last
    // one.
    //
    // Items the operator typed by hand carry no transcript_id and are
    // untouched by this.
    // Everything from this transcript except what a post was written from.
    //
    // post_sources.pov_id cascades on delete, so clearing the whole set takes
    // the traceability of every post already written from this interview with
    // it - which is the one thing CLAUDE.md says must not be simplified away.
    // Re-running extraction after a prompt change is maintenance; it must not
    // quietly turn finished posts into posts that cite nothing.
    //
    // A kept item may end up resembling a newly extracted one. That is a
    // duplicate the operator can see and delete, which is a far better failure
    // than evidence disappearing from under a published post.
    const { data: cited } = await supabase
      .from('post_sources')
      .select('pov_id')
      .eq('client_id', clientId)

    const keep = new Set((cited ?? []).map((r) => r.pov_id as string))

    const clear = supabase
      .from('pov_items')
      .delete()
      .eq('transcript_id', transcriptId)
      .eq('client_id', clientId)

    const { error: clearError } = keep.size
      ? await clear.not('id', 'in', `(${[...keep].join(',')})`)
      : await clear

    if (clearError) {
      throw new Error(`Could not clear previous vault items: ${clearError.message}`)
    }

    if (keep.size) {
      console.log('[transcripts] kept', keep.size, 'vault item(s) cited by existing posts')
    }

    const { error } = await supabase.from('pov_items').insert(
      kept.map((item) => ({
        client_id: clientId,
        transcript_id: transcriptId,
        content: item.text,
        category: item.type,
        quote: item.quote,
      }))
    )

    if (error) {
      throw new Error(`Could not save vault items: ${error.message}`)
    }
  }

  const { error } = await supabase
    .from('transcripts')
    .update({ processed_at: new Date().toISOString(), item_count: kept.length })
    .eq('id', transcriptId)

  if (error) {
    throw new Error(`Could not mark transcript processed: ${error.message}`)
  }

  return { kept: kept.length, counts }
}
