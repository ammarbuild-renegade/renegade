'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { proposeIdeas } from '@/lib/posts/ideas'
import { writeFromIdeas } from '@/lib/posts/batch'
import { writePost } from '@/lib/posts/write'

/**
 * The post workspace. Feature 11.
 *
 * Everything that makes or changes a draft happens from `/posts`: suggesting
 * a few from the interview, regenerating one that did not land, and the small
 * edits that do not deserve a trip to the detail screen.
 *
 * Saving an edit is deliberately not here - `savePostContent` on the detail
 * screen already does it, with the status guard that matters. Two actions
 * writing one field drift, and the drift shows up as an edit that silently
 * does not save.
 */

/** The operator behind this request, or null. Not merely a signed-in user:
 *  Phase 5 gives clients logins, and a client must never reach a generator. */
async function operatorFor(clientId: string) {
  const supabase = await createClient()
  const { data: claims } = await supabase.auth.getClaims()
  const operatorId = claims?.claims?.sub
  if (!operatorId) return null

  const { data: client } = await supabase
    .from('clients')
    .select('id')
    .eq('id', clientId)
    .eq('operator_id', operatorId)
    .maybeSingle()

  return client ? { supabase, operatorId } : null
}

/** What the screen shows for each suggestion. The idea flattened onto its
 *  outcome, so one row renders without the caller holding both. */
export type BatchSummary = {
  angle: string
  rationale: string
  pillarName: string
  r3Objective: string
  postId?: string
  failed: string[]
  error?: string
}

/**
 * Propose a few posts from the interview, and write them. Feature 11.
 *
 * The manual path above is still the precise one: pick a pillar, pick the
 * items, get one post. This is the path the operator actually uses, because
 * choosing a pillar and ticking vault items for every post is most of the work
 * and the material can do it.
 *
 * Proposing and writing are one action on purpose. A review step between them
 * reads well on paper and in practice means the operator judges four arguments
 * in the abstract, which is harder than judging four posts and costs a round
 * trip. A bad draft is deleted in one click; a bad idea shown as a sentence is
 * a decision.
 *
 * Clicking it again is "more": `proposeIdeas` is given the posts that already
 * exist and told not to repeat their arguments.
 */
export async function suggestPosts(
  clientId: string,
  count?: number
): Promise<{ results?: BatchSummary[]; error?: string }> {
  if (!z.uuid().safeParse(clientId).success) return { error: 'Unknown client.' }

  const auth = await operatorFor(clientId)
  if (!auth) return { error: 'You are not signed in as an operator for this client.' }

  try {
    const ideas = await proposeIdeas({ clientId, count })
    if (ideas.length === 0) {
      return { error: 'No ideas came back that the interview could support. Try again.' }
    }

    const results = await writeFromIdeas(clientId, ideas)

    revalidatePath(`/c/${clientId}`)
    revalidatePath(`/c/${clientId}/posts`)

    return {
      results: results.map((r) => ({
        angle: r.idea.angle,
        rationale: r.idea.rationale,
        pillarName: r.idea.pillarName,
        r3Objective: r.idea.r3Objective,
        postId: r.postId,
        failed: r.failed,
        error: r.error,
      })),
    }
  } catch (e) {
    return {
      error: e instanceof Error ? e.message : 'The ideas could not be generated. Try again.',
    }
  }
}

/**
 * Write the post again, from the same pillar and the same vault items.
 *
 * The drafts it produces are added to the post rather than replacing it: the
 * two already there stay, and the operator picks between all of them through
 * the existing draft chooser. Nothing is destroyed by pressing this, which is
 * what makes it safe to press.
 *
 * Only while the post is a draft. Once it reaches review a client may have
 * opened the token link, and quietly changing what sits under that link is
 * how approved text stops being the text that was approved.
 */
export async function regeneratePost(
  clientId: string,
  postId: string
): Promise<{ failed?: string[]; error?: string }> {
  if (!z.uuid().safeParse(clientId).success || !z.uuid().safeParse(postId).success) {
    return { error: 'Unknown post.' }
  }

  const auth = await operatorFor(clientId)
  if (!auth) return { error: 'You are not signed in as an operator for this client.' }

  const { data: post } = await auth.supabase
    .from('posts')
    .select('id, status, pillar_id')
    .eq('id', postId)
    .eq('client_id', clientId)
    .maybeSingle()

  if (!post) return { error: 'That post no longer exists.' }
  if (post.status !== 'draft') {
    return { error: `This post is ${post.status}, so it can no longer be regenerated.` }
  }
  if (!post.pillar_id) {
    return { error: 'That post has no pillar, so there is nothing to write it from again.' }
  }

  // The same material as the first time. Read from post_sources rather than
  // asked for again, so regenerate means "write this again" and not "write
  // something else" - and so a post that is regenerated five times still
  // traces to exactly what it always traced to.
  const { data: sources } = await auth.supabase
    .from('post_sources')
    .select('pov_id')
    .eq('post_id', postId)
    .eq('client_id', clientId)

  const povIds = (sources ?? []).map((s) => s.pov_id as string)
  if (povIds.length === 0) {
    return { error: 'That post records no vault items, so it cannot be written again.' }
  }

  try {
    const result = await writePost({
      clientId,
      pillarId: post.pillar_id,
      povIds,
      intoPostId: postId,
    })

    revalidatePath(`/c/${clientId}/posts`)
    revalidatePath(`/c/${clientId}/posts/${postId}`)

    return { failed: result.failed.map((f) => `${f.provider}: ${f.reason}`) }
  } catch (e) {
    return {
      error: e instanceof Error ? e.message : 'The post could not be written again. Try again.',
    }
  }
}
