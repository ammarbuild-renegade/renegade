'use server'

import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { gatherClientMaterial, generateFromPrompt } from '@/lib/brand/generate'

/**
 * The brief is not stored.
 *
 * CLAUDE.md's data model has no table for it, and a brief is generated fresh
 * before each interview from whatever is current - a saved one would go stale
 * the moment the client uploads another post. The action returns it and the
 * screen holds it; the operator prints or copies it.
 *
 * If it ever needs saving, that is a schema change to propose rather than make
 * quietly.
 */

const Brief = z.object({
  themes: z.array(z.string().min(1).max(600)).max(8),
  questions: z.array(z.string().min(1).max(600)).max(20),
  gaps: z.array(z.string().min(1).max(600)).max(10),
})

export type Brief = z.infer<typeof Brief>

export async function generateBrief(clientId: string): Promise<{ error?: string; brief?: Brief }> {
  const supabase = await createClient()
  const { data: claims } = await supabase.auth.getClaims()
  const operatorId = claims?.claims?.sub
  if (!operatorId) return { error: 'You are not signed in as an operator.' }

  const { data: operator } = await supabase
    .from('operators')
    .select('id')
    .eq('id', operatorId)
    .maybeSingle()
  if (!operator) return { error: 'You are not signed in as an operator.' }

  const material = await gatherClientMaterial(clientId)

  if (!material.questionnaire && material.pastPosts.length === 0) {
    return { error: 'This client has no questionnaire and no past posts yet.' }
  }

  const { data: blueprint } = await supabase
    .from('blueprints')
    .select('positioning, audience, point_of_view')
    .eq('client_id', clientId)
    .maybeSingle()

  try {
    const brief = await generateFromPrompt(
      'interview-prep',
      {
        QUESTIONNAIRE: material.questionnaire,
        PAST_POSTS: material.pastPosts,
        BLUEPRINT: blueprint,
      },
      Brief
    )
    return { brief }
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Generation failed.' }
  }
}
