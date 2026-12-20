import type { SupabaseClient } from '@supabase/supabase-js'
import { writePost } from './write'
import type { ProposedIdea } from './ideas'

/**
 * Writing a set of proposed ideas into a set of drafts.
 *
 * Deliberately thin: it runs `writePost` once per idea and reports what
 * happened to each. Everything that makes a post good already lives in
 * writePost, and a batch that reimplemented any of it would be a second place
 * for the prompt, the gold set and the interview to be assembled differently.
 */

export type BatchResult = {
  idea: ProposedIdea
  postId?: string
  /** Providers that failed for this post. One failing is normal; both failing
   *  means no draft, and `postId` is absent. */
  failed: string[]
  error?: string
}

/**
 * All of them at once.
 *
 * Three or four posts is a small enough fan-out not to need a queue, and
 * sequential generation is what makes this too slow to run inside a request:
 * four posts at fifteen seconds each is a minute of waiting, where in parallel
 * it is fifteen seconds. If the count ever grows past a handful this needs a
 * concurrency limit, and a background job rather than a request.
 *
 * `allSettled`, not `all`. One idea failing - a provider out of credit, a
 * vault item deleted between proposing and writing - must leave the operator
 * with the other three, not with nothing. The same reasoning as the two
 * providers inside writePost, one level up.
 */
export async function writeFromIdeas(
  clientId: string,
  ideas: ProposedIdea[],
  db?: SupabaseClient
): Promise<BatchResult[]> {
  const settled = await Promise.allSettled(
    ideas.map((idea) => writePost({ clientId, pillarId: idea.pillarId, povIds: idea.povIds, db }))
  )

  return settled.map((outcome, i) => {
    const idea = ideas[i]
    if (outcome.status === 'rejected') {
      const reason = outcome.reason
      return {
        idea,
        failed: [],
        error: reason instanceof Error ? reason.message : 'This one could not be written.',
      }
    }
    return {
      idea,
      postId: outcome.value.postId,
      failed: outcome.value.failed.map((f) => `${f.provider}: ${f.reason}`),
    }
  })
}
