'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { gatherClientMaterial, generateFromPrompt } from '@/lib/brand/generate'

const Blueprint = z.object({
  positioning: z.string().min(1).max(4000),
  audience: z.string().min(1).max(4000),
  point_of_view: z.array(z.string().min(1).max(600)).max(12),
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

export async function generateBlueprint(clientId: string) {
  const supabase = await requireOperator()
  if (!supabase) return { error: 'You are not signed in as an operator.' }

  const material = await gatherClientMaterial(clientId)

  if (material.pastPosts.length === 0 && !material.questionnaire) {
    return { error: 'This client has no questionnaire and no past posts yet.' }
  }

  let data
  try {
    data = await generateFromPrompt(
      'blueprint',
      {
        QUESTIONNAIRE: material.questionnaire,
        PAST_POSTS: material.pastPosts,
        // Reference posts are passed here and nowhere near the Voice Card's
        // gold set. What someone admires is evidence of what they want to be
        // known for, which is this document's subject; it is not evidence of
        // how they write.
        REFERENCE_POSTS: material.referencePosts,
      },
      Blueprint
    )
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Generation failed.' }
  }

  const { error } = await supabase.from('blueprints').upsert(
    {
      client_id: clientId,
      positioning: data.positioning,
      audience: data.audience,
      point_of_view: data.point_of_view,
      generated_at: new Date().toISOString(),
      edited_at: null,
    },
    { onConflict: 'client_id' }
  )

  if (error) return { error: 'Generated the Blueprint but could not save it.' }

  revalidatePath(`/c/${clientId}/blueprint`)
  return { ok: true }
}

const Edit = z.object({
  clientId: z.uuid(),
  positioning: z.string().min(1).max(4000),
  audience: z.string().min(1).max(4000),
  point_of_view: z.array(z.string().min(1).max(600)).max(12),
})

/** Saves the operator's corrections. Sets edited_at. */
export async function saveBlueprint(input: z.input<typeof Edit>) {
  const parsed = Edit.safeParse(input)
  if (!parsed.success) return { error: parsed.error.issues[0].message }

  const supabase = await requireOperator()
  if (!supabase) return { error: 'You are not signed in as an operator.' }

  const { clientId, ...fields } = parsed.data

  const { error } = await supabase
    .from('blueprints')
    .update({ ...fields, edited_at: new Date().toISOString() })
    .eq('client_id', clientId)

  if (error) return { error: 'Could not save your changes.' }

  revalidatePath(`/c/${clientId}/blueprint`)
  return { ok: true }
}
