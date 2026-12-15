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
 * The distinct speaker labels in a parsed transcript, in the order they first
 * speak.
 *
 * The filters in 4.3 scope the verbatim check to turns belonging to one
 * speaker, so the label they are given has to be a label that is actually in
 * the file. Deriving the list here means a mismatch can be reported with the
 * real options in it, rather than discovered as an empty vault.
 */
export function speakerLabelsIn(content: string): string[] {
  const labels = new Set<string>()

  for (const turn of content.split(/\n{2,}/)) {
    const match = turn.match(/^([^:\r\n]{1,80}):\s/)
    if (match) labels.add(match[1].trim())
  }

  return [...labels]
}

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
