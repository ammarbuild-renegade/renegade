'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { gatherClientMaterial, generateFromPrompt } from '@/lib/brand/generate'

const R3 = z.enum(['Reach', 'Resonance', 'Revenue'])

const Generated = z.object({
  pillars: z
    .array(
      z.object({
        name: z.string().min(1).max(120),
        description: z.string().min(1).max(1200),
        r3_objective: R3,
        // min(1) and the trim check below are both deliberate. The database
        // says not null, which a blank string satisfies - and a blank-evidence
        // pillar is exactly the ungrounded pillar this feature exists to stop.
        evidence: z.string().min(1).max(1200),
      })
    )
    .min(1)
    .max(8),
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

export async function generatePillars(clientId: string) {
  const supabase = await requireOperator()
  if (!supabase) return { error: 'You are not signed in as an operator.' }

  const material = await gatherClientMaterial(clientId)

  const [{ data: blueprint }, { data: pov }] = await Promise.all([
    supabase
      .from('blueprints')
      .select('positioning, audience, point_of_view')
      .eq('client_id', clientId)
      .maybeSingle(),
    supabase
      .from('pov_items')
      .select('content, category, quote')
      .eq('client_id', clientId)
      .order('created_at'),
  ])

  if (!blueprint && !material.questionnaire && (pov ?? []).length === 0) {
    return { error: 'Generate the Blueprint, or add vault items, before generating pillars.' }
  }

  let data
  try {
    data = await generateFromPrompt(
      'pillars',
      {
        BLUEPRINT: blueprint,
        POV_ITEMS: pov ?? [],
        QUESTIONNAIRE: material.questionnaire,
      },
      Generated
    )
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Generation failed.' }
  }

  // Drop anything whose evidence is only whitespace before it reaches the
  // database. The not-null constraint would accept "   ".
  const grounded = data.pillars.filter((p) => p.evidence.trim().length > 0)
  const dropped = data.pillars.length - grounded.length

  if (grounded.length === 0) {
    return { error: 'The model returned no pillar with evidence. Nothing was saved.' }
  }

  const { data: existing } = await supabase.from('pillars').select('id').eq('client_id', clientId)

  // Insert first, delete after. If the insert fails the old set is still
  // there, which is better than a client with no pillars and no way back.
  const { error: insertError } = await supabase.from('pillars').insert(
    grounded.map((p, i) => ({
      client_id: clientId,
      name: p.name.trim(),
      description: p.description.trim(),
      r3_objective: p.r3_objective,
      evidence: p.evidence.trim(),
      sort_order: i,
    }))
  )

  if (insertError) return { error: 'Generated the pillars but could not save them.' }

  if (existing?.length) {
    await supabase
      .from('pillars')
      .delete()
      .in(
        'id',
        existing.map((p) => p.id)
      )
  }

  revalidatePath(`/c/${clientId}/pillars`)
  return { ok: true, dropped }
}

const Edit = z.object({
  id: z.uuid(),
  clientId: z.uuid(),
  name: z.string().min(1).max(120),
  description: z.string().min(1).max(1200),
  r3_objective: R3,
  evidence: z.string().min(1).max(1200),
})

export async function savePillar(input: z.input<typeof Edit>) {
  const parsed = Edit.safeParse(input)
  if (!parsed.success) return { error: parsed.error.issues[0].message }

  const { id, clientId, ...fields } = parsed.data

  if (!fields.evidence.trim()) {
    return { error: 'A pillar needs evidence — the line that justifies it.' }
  }

  const supabase = await requireOperator()
  if (!supabase) return { error: 'You are not signed in as an operator.' }

  const { error } = await supabase
    .from('pillars')
    .update({
      name: fields.name.trim(),
      description: fields.description.trim(),
      r3_objective: fields.r3_objective,
      evidence: fields.evidence.trim(),
    })
    .eq('id', id)
    .eq('client_id', clientId)

  if (error) return { error: 'Could not save your changes.' }

  revalidatePath(`/c/${clientId}/pillars`)
  return { ok: true }
}

export async function deletePillar(clientId: string, id: string) {
  const supabase = await requireOperator()
  if (!supabase) return { error: 'You are not signed in as an operator.' }

  const { error } = await supabase.from('pillars').delete().eq('id', id).eq('client_id', clientId)

  if (error) return { error: 'Could not delete that pillar.' }

  revalidatePath(`/c/${clientId}/pillars`)
  return { ok: true }
}

/** Takes the ids in their new order and writes sort_order to match. */
export async function reorderPillars(clientId: string, ids: string[]) {
  const parsed = z.array(z.uuid()).max(20).safeParse(ids)
  if (!parsed.success) return { error: 'Bad order.' }

  const supabase = await requireOperator()
  if (!supabase) return { error: 'You are not signed in as an operator.' }

  for (const [i, id] of parsed.data.entries()) {
    const { error } = await supabase
      .from('pillars')
      .update({ sort_order: i })
      .eq('id', id)
      .eq('client_id', clientId)

    if (error) return { error: 'Could not save the new order.' }
  }

  revalidatePath(`/c/${clientId}/pillars`)
  return { ok: true }
}
