'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { gatherClientMaterial } from '@/lib/brand/generate'
import { writeVoiceCard, voiceCardReadiness, describeMissing } from '@/lib/brand/voice-card'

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

  // The same readiness rule the automatic path uses, so pressing the button
  // early tells the operator what is missing rather than producing a card
  // built on nothing and leaving them to notice.
  const material = await gatherClientMaterial(clientId, supabase)
  const { count: transcriptCount } = await supabase
    .from('transcripts')
    .select('id', { count: 'exact', head: true })
    .eq('client_id', clientId)
    .not('processed_at', 'is', null)

  const readiness = voiceCardReadiness({
    hasQuestionnaire: Boolean(material.questionnaire),
    pastPostCount: material.pastPosts.length,
    hasProcessedTranscript: (transcriptCount ?? 0) > 0,
  })

  if (!readiness.ready) {
    return { error: describeMissing(readiness.missing).join(' ') }
  }

  try {
    const result = await writeVoiceCard(supabase, clientId)
    revalidatePath(`/c/${clientId}/voice-card`)
    return { ok: true, coldStart: result.coldStart, dropped: result.dropped }
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Generation failed.' }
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
