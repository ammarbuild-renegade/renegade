'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { writePost } from '@/lib/posts/write'

/**
 * Starting the post writer. Feature 11.
 *
 * Sections 6 and 7 built the writer and the hooks, and section 8.2 built the
 * screen that compares the two drafts - but the guide specifies that screen at
 * `/posts/[postId]`, so every part of feature 11 assumed a post that already
 * existed. Nothing created one. This is that missing step, and nothing more:
 * it validates, calls writePost, and hands back the id of the post it made.
 *
 * No model call and no insert happens here. Both live in writePost, which
 * already enforces rule 5 - two providers tried in parallel, and if neither
 * returns a usable draft it throws before any row is written, so a failed
 * generation leaves nothing behind to clean up.
 */

const Input = z.object({
  clientId: z.uuid(),
  pillarId: z.uuid(),
  // At least one. writePost refuses an empty list too, but refusing it here
  // means the operator is told by the form rather than by an exception, and
  // the model is never called for a request that cannot succeed.
  povIds: z.array(z.uuid()).min(1).max(12),
})

export async function generatePost(
  input: z.input<typeof Input>
): Promise<{ postId?: string; failed?: string[]; error?: string }> {
  const parsed = Input.safeParse(input)
  if (!parsed.success) {
    return { error: 'Pick a pillar and at least one vault item.' }
  }

  const { clientId, pillarId, povIds } = parsed.data

  // Operator, not merely signed in. Clients get logins in Phase 5 and must
  // never reach a generator - it spends API credit on an account we control
  // and do not meter per client.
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

  // The pillar and the items are checked against this client before the
  // model is called. RLS would already refuse another operator's rows, but
  // it would refuse them *inside* writePost, after the prompt had been built
  // and possibly after a provider had been billed.
  const [{ data: pillar }, { data: items }] = await Promise.all([
    supabase
      .from('pillars')
      .select('id')
      .eq('id', pillarId)
      .eq('client_id', clientId)
      .maybeSingle(),
    supabase.from('pov_items').select('id').eq('client_id', clientId).in('id', povIds),
  ])

  if (!pillar) return { error: 'That pillar does not belong to this client.' }
  if ((items?.length ?? 0) !== povIds.length) {
    return { error: 'One of those vault items no longer exists.' }
  }

  try {
    const result = await writePost({ clientId, pillarId, povIds })

    revalidatePath(`/c/${clientId}`)
    revalidatePath(`/c/${clientId}/posts/${result.postId}`)

    // `failed` is surfaced rather than swallowed: one provider failing is a
    // normal outcome - the Anthropic account ran dry mid-Phase-2 - and it
    // halves the comparison the next screen exists for, so the operator is
    // told instead of silently getting one draft.
    //
    // `result.coldStart` is deliberately not returned. It describes the
    // client's gold set, not this generation, and a transient message on a
    // page the operator immediately leaves is the wrong place for it. It
    // belongs on the Voice Card and the post screen, and is not shown on
    // either yet.
    return {
      postId: result.postId,
      failed: result.failed.map((f) => `${f.provider}: ${f.reason}`),
    }
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'The post could not be written. Try again.' }
  }
}
