'use server'

import { revalidatePath } from 'next/cache'
import { approve, editHook, leaveFeedback } from '@/lib/posts/client-actions'

/**
 * The portal's server actions. Phase 5, section 7.
 *
 * Thin, like the token page's: each one fixes the caller as the signed-in
 * client and hands over to the shared actions in lib/posts/client-actions.ts,
 * where the authorising happens. The caller carries no identifier at all here
 * - resolveCaller reads the session - so there is nothing in a request body
 * for anyone to aim at another client's post.
 */

export async function editHookInPortal(postId: string, hook: string): Promise<{ error?: string }> {
  const result = await editHook({ kind: 'client' }, postId, hook)
  if (!result.error) {
    revalidatePath('/portal')
    revalidatePath(`/portal/${postId}`)
  }
  return result
}

export async function leaveFeedbackInPortal(
  postId: string,
  body: string
): Promise<{ error?: string }> {
  const result = await leaveFeedback({ kind: 'client' }, postId, body)
  if (!result.error) revalidatePath(`/portal/${postId}`)
  return result
}

export async function approveInPortal(postId: string): Promise<{ error?: string }> {
  const result = await approve({ kind: 'client' }, postId)
  if (!result.error) {
    revalidatePath('/portal')
    revalidatePath(`/portal/${postId}`)
  }
  return result
}
