'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { gatherClientMaterial, generateFromPrompt, isColdStart } from '@/lib/brand/generate'

const VoiceCard = z.object({
  sketch: z.string().min(1).max(4000),
  banned_structures: z.array(z.string().min(1).max(300)).max(40),
  gold_set_ids: z.array(z.string()).max(20),
})

async function requireOperator() {
  const supabase = await createClient()
  const { data: claims } = await supabase.auth.getClaims()
  const id = claims?.claims?.sub
  if (!id) return null

  const { data: operator } = await supabase
    .from('operators')
    .select('id')
    .eq('id', id)
    .maybeSingle()
  return operator ? supabase : null
}

export async function generateVoiceCard(clientId: string) {
  const supabase = await requireOperator()
  if (!supabase) return { error: 'You are not signed in as an operator.' }

  const material = await gatherClientMaterial(clientId)

  if (material.pastPosts.length === 0 && !material.questionnaire) {
    return { error: 'This client has no questionnaire and no past posts yet.' }
  }

  let data
  try {
    data = await generateFromPrompt(
      'voice-card',
      { QUESTIONNAIRE: material.questionnaire, PAST_POSTS: material.pastPosts },
      VoiceCard
    )
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Generation failed.' }
  }

  // The prompt is told to return only ids it was given. Check anyway.
  //
  // A reference post reaching the gold set is the bug that stays silent until
  // voice scoring in Phase 6 and is unattributable by then: the model writes
  // like the creator the client admires, the score says it matches, and
  // nothing anywhere says why.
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

  if (error) return { error: 'Generated the Voice Card but could not save it.' }

  revalidatePath(`/c/${clientId}/voice-card`)
  return {
    ok: true,
    coldStart: isColdStart(material),
    dropped: data.gold_set_ids.length - goldSet.length,
  }
}

const Edit = z.object({
  clientId: z.uuid(),
  sketch: z.string().min(1).max(4000),
  banned_structures: z.array(z.string().min(1).max(300)).max(40),
  gold_set_ids: z.array(z.uuid()).max(20),
})

/** Saves the operator's corrections. Sets edited_at - the whole point of the screen. */
export async function saveVoiceCard(input: z.input<typeof Edit>) {
  const parsed = Edit.safeParse(input)
  if (!parsed.success) return { error: parsed.error.issues[0].message }

  const supabase = await requireOperator()
  if (!supabase) return { error: 'You are not signed in as an operator.' }

  const { clientId, ...fields } = parsed.data

  // The same check generateVoiceCard makes, on the way back in. The ids here
  // come from a form, and a document can have been retyped since the page was
  // rendered, so neither the client nor the earlier filter can be trusted to
  // have kept a reference post out of the gold set.
  const { data: own } = await supabase
    .from('source_documents')
    .select('id')
    .eq('client_id', clientId)
    .eq('type', 'past_post')

  const ownIds = new Set((own ?? []).map((p) => p.id))
  const goldSetIds = fields.gold_set_ids.filter((id) => ownIds.has(id))

  const { error } = await supabase
    .from('voice_cards')
    .update({ ...fields, gold_set_ids: goldSetIds, edited_at: new Date().toISOString() })
    .eq('client_id', clientId)

  if (error) return { error: 'Could not save your changes.' }

  revalidatePath(`/c/${clientId}/voice-card`)
  return { ok: true }
}
