/**
 * The only code path that writes a voice_scores row. Phase 6 section 2.
 *
 * Everything else calls this. Keeping the insert in one function is what makes
 * the three rules below enforceable rather than remembered: they live here, and
 * a caller cannot skip them by writing its own insert.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { composite, computedDimensions, isColdStart, scorerFor } from '@/lib/scoring/voice'
import { scoreModelDimension } from '@/lib/scoring/voice-model'

export type ScoreAndPersistInput = {
  postId: string
  clientId: string
  /** The text being judged: a draft's body, or the post's. */
  text: string
  /** The draft this text came from, when it came from one. */
  draftId?: string | null
  /** Which model wrote it, so the other one judges it. */
  writtenBy?: 'claude' | 'openai' | null
  db?: SupabaseClient
}

export type PersistedScore = {
  id: string
  composite: number
  coldStart: boolean
  goldSetSize: number
}

/**
 * Scores one piece of text against its client's voice and records the result.
 *
 * Throws on any failure and writes nothing: rule 5 in CLAUDE.md, a failed call
 * leaves no partial record. A row carrying five dimensions and a composite
 * weighted over 0.75 is worse than no row at all, because it looks like a
 * score and nothing downstream could tell the difference.
 *
 * The caller is responsible for deciding what a throw means. It must never
 * mean the operator loses their drafts - see docs/PHASE-6-BUILD.md section 3.
 */
export async function scoreAndPersist({
  postId,
  clientId,
  text,
  draftId = null,
  writtenBy = null,
  db,
}: ScoreAndPersistInput): Promise<PersistedScore> {
  const supabase = db ?? (await createClient())

  const { data: card, error: cardError } = await supabase
    .from('voice_cards')
    .select('sketch, gold_set_ids, post_length_pref, emoji_policy')
    .eq('client_id', clientId)
    .single()

  if (cardError || !card) {
    throw new Error(`No Voice Card for client ${clientId}; nothing to score against.`)
  }

  const goldSet = await loadGoldSet(supabase, clientId, card.gold_set_ids ?? [])

  const computed = computedDimensions({
    post: text,
    goldSet,
    lengthPref: card.post_length_pref,
    emojiPolicy: card.emoji_policy,
  })

  // The only network call. Throws on a malformed response, before any write.
  const { dimension: judgement, model } = await scoreModelDimension({
    post: text,
    voiceSketch: card.sketch,
    goldSet,
    writtenBy,
  })

  const dimensions = [...computed, judgement]
  const score = composite(dimensions)

  const { data: row, error: insertError } = await supabase
    .from('voice_scores')
    .insert({
      client_id: clientId,
      post_id: postId,
      draft_id: draftId,
      dimensions,
      composite: score,
      scored_by: scorerFor(writtenBy),
      scoring_model: model,
      written_by: writtenBy,
      cold_start: isColdStart(goldSet.length),
      gold_set_size: goldSet.length,
    })
    .select('id')
    .single()

  if (insertError || !row) {
    throw new Error(`Scored post ${postId} but could not save it: ${insertError?.message}`)
  }

  return {
    id: row.id,
    composite: score,
    coldStart: isColdStart(goldSet.length),
    goldSetSize: goldSet.length,
  }
}

/**
 * The client's own posts, by id, and nothing else.
 *
 * Two guards, and the second is the one that matters. Selecting by
 * gold_set_ids is what CLAUDE.md requires - querying source_documents for the
 * client's posts instead would sweep up reference_post rows, which are posts
 * by creators the client admires. Those describe where the client wants to get
 * to, not how they write, and a score computed against them is still a number
 * between 0 and 1 while measuring entirely the wrong target.
 *
 * The type filter is defence in depth against an id that should never have
 * been in gold_set_ids reaching the scorer anyway. It costs nothing, and the
 * failure it prevents is silent.
 */
async function loadGoldSet(
  supabase: SupabaseClient,
  clientId: string,
  ids: string[]
): Promise<string[]> {
  if (ids.length === 0) return []

  const { data, error } = await supabase
    .from('source_documents')
    .select('content')
    .eq('client_id', clientId)
    .eq('type', 'past_post')
    .in('id', ids)

  if (error) {
    throw new Error(`Could not load the gold set for client ${clientId}: ${error.message}`)
  }

  return (data ?? []).map((d) => d.content).filter((c): c is string => Boolean(c))
}
