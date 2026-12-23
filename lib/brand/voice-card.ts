import { z } from 'zod'
import type { SupabaseClient } from '@supabase/supabase-js'
import { gatherClientMaterial, generateFromPrompt, isColdStart } from './generate'
import { voiceCardReadiness, type MissingMaterial } from './voice-card-readiness'

export {
  voiceCardReadiness,
  describeMissing,
  type MissingMaterial,
  type Readiness,
} from './voice-card-readiness'

/**
 * Making the Voice Card, and deciding when there is enough to make it from.
 *
 * It used to be a button the operator remembered to press. The material it
 * needs arrives through onboarding and the first interview, so the moment it
 * becomes possible is knowable, and a card that only exists when someone
 * remembers is a client whose posts are written against nothing.
 *
 * The generate-and-save part lives here rather than in the screen's action
 * because there are now two callers. Two copies would drift, and the drift
 * would be a reference post reaching one gold set and not the other.
 */

export const VoiceCardShape = z.object({
  sketch: z.string().min(1).max(4000),
  banned_structures: z.array(z.string().min(1).max(300)).max(40),
  gold_set_ids: z.array(z.string()).max(20),
})

/**
 * Generate the card and save it. Writes only after a validated response.
 *
 * Returns what the operator needs told: whether this client is cold start, and
 * how many ids the model offered for the gold set that were not the client's
 * own posts.
 */
export async function writeVoiceCard(supabase: SupabaseClient, clientId: string) {
  const material = await gatherClientMaterial(clientId, supabase)

  const data = await generateFromPrompt(
    'voice-card',
    { QUESTIONNAIRE: material.questionnaire, PAST_POSTS: material.pastPosts },
    VoiceCardShape
  )

  // The prompt is told to return only ids it was given. Check anyway.
  //
  // A reference post reaching the gold set is the bug that stays silent until
  // voice scoring and is unattributable by then: the model writes like the
  // creator the client admires, the score says it matches, and nothing
  // anywhere says why.
  const allowed = new Set(material.pastPosts.map((p) => p.id))
  const goldSet = data.gold_set_ids.filter((id) => allowed.has(id))

  const { error } = await supabase.from('voice_cards').upsert(
    {
      client_id: clientId,
      sketch: data.sketch,
      banned_structures: data.banned_structures,
      gold_set_ids: goldSet,
      generated_at: new Date().toISOString(),
      edited_at: null,
    },
    { onConflict: 'client_id' }
  )

  if (error) throw new Error('Generated the Voice Card but could not save it.')

  return {
    coldStart: isColdStart(material),
    dropped: data.gold_set_ids.length - goldSet.length,
  }
}

export type AutoResult =
  | { generated: true; coldStart: boolean }
  | {
      generated: false
      reason: 'already exists' | 'not ready' | 'failed'
      missing?: MissingMaterial[]
    }

/**
 * Generate the Voice Card if the material is there and there is no card yet.
 *
 * Called after onboarding and after an interview is processed - whichever
 * completes the set. Safe to call every time: it returns without spending
 * anything when there is already a card, which matters because the alternative
 * is overwriting one the operator has edited.
 *
 * Never throws. Its callers are finishing somebody's onboarding or an upload,
 * and neither should fail because a Voice Card did not come back.
 */
export async function generateVoiceCardIfReady(
  supabase: SupabaseClient,
  clientId: string
): Promise<AutoResult> {
  try {
    const [
      { data: existing },
      { count: pastPostCount },
      { count: transcriptCount },
      { count: qCount },
    ] = await Promise.all([
      supabase.from('voice_cards').select('client_id').eq('client_id', clientId).maybeSingle(),
      supabase
        .from('source_documents')
        .select('id', { count: 'exact', head: true })
        .eq('client_id', clientId)
        .eq('type', 'past_post'),
      supabase
        .from('transcripts')
        .select('id', { count: 'exact', head: true })
        .eq('client_id', clientId)
        .not('processed_at', 'is', null),
      supabase
        .from('source_documents')
        .select('id', { count: 'exact', head: true })
        .eq('client_id', clientId)
        .eq('type', 'questionnaire'),
    ])

    if (existing) return { generated: false, reason: 'already exists' }

    const readiness = voiceCardReadiness({
      hasQuestionnaire: (qCount ?? 0) > 0,
      pastPostCount: pastPostCount ?? 0,
      hasProcessedTranscript: (transcriptCount ?? 0) > 0,
    })

    if (!readiness.ready) {
      console.log('[voice-card] not ready for', clientId, readiness.missing)
      return { generated: false, reason: 'not ready', missing: readiness.missing }
    }

    const result = await writeVoiceCard(supabase, clientId)
    console.log('[voice-card] generated for', clientId, result.coldStart ? '(cold start)' : '')
    return { generated: true, coldStart: result.coldStart }
  } catch (e) {
    // Logged, not thrown. The client has finished their onboarding either way,
    // and the screen still offers the button.
    console.log('[voice-card] automatic generation failed for', clientId, e)
    return { generated: false, reason: 'failed' }
  }
}
