import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'
import { mintReviewToken } from './review'

export const POST_STATUSES = [
  'draft',
  'qa',
  'review',
  'approved',
  'scheduled',
  'published',
] as const

export type PostStatus = (typeof POST_STATUSES)[number]
export type OperatorTargetStatus = 'qa' | 'review' | 'draft'

const allowedTransitions: Record<PostStatus, readonly OperatorTargetStatus[]> = {
  draft: ['qa'],
  qa: ['review', 'draft'],
  review: ['draft'],
  approved: [],
  scheduled: [],
  published: [],
}

export function canTransitionPostStatus(
  currentStatus: PostStatus,
  nextStatus: OperatorTargetStatus
): boolean {
  return allowedTransitions[currentStatus].includes(nextStatus)
}

type TransitionResult = { status: OperatorTargetStatus; reviewToken?: string } | { error: string }

/**
 * Apply one of the operator's status transitions after checking the current
 * row and its client scope. The expected status is only a stale-tab guard;
 * authorization and the transition itself use the status read from the DB.
 */
export async function transitionPostStatus(
  db: SupabaseClient<Database>,
  clientId: string,
  postId: string,
  expectedStatus: PostStatus,
  nextStatus: OperatorTargetStatus
): Promise<TransitionResult> {
  const { data: post, error: readError } = await db
    .from('posts')
    .select('id, status')
    .eq('id', postId)
    .eq('client_id', clientId)
    .maybeSingle()

  if (readError || !post) return { error: 'That post could not be found.' }

  const currentStatus = post.status as PostStatus
  if (currentStatus !== expectedStatus) {
    return { error: 'This post changed in another tab. Reload and try again.' }
  }

  if (!canTransitionPostStatus(currentStatus, nextStatus)) {
    return { error: `A post at ${currentStatus} cannot move to ${nextStatus}.` }
  }

  if (nextStatus === 'review') {
    // The expected-status condition keeps the shared token helper from
    // accepting a concurrent change from QA back to draft.
    const result = await mintReviewToken(postId, db, 'qa')
    if ('error' in result) return result
    return { status: 'review', reviewToken: result.token }
  }

  const update =
    nextStatus === 'draft'
      ? {
          status: 'draft',
          review_token: null,
          review_requested_at: null,
          token_expires_at: null,
          edited_at: new Date().toISOString(),
        }
      : { status: 'qa', edited_at: new Date().toISOString() }

  const { data: updated, error: updateError } = await db
    .from('posts')
    .update(update)
    .eq('id', postId)
    .eq('client_id', clientId)
    .eq('status', currentStatus)
    .select('id')
    .maybeSingle()

  if (updateError) return { error: 'The post status could not be changed. Try again.' }
  if (!updated) return { error: 'This post changed in another tab. Reload and try again.' }

  return { status: nextStatus }
}
