'use server'

import { revalidatePath } from 'next/cache'
import { approve, editHook, leaveFeedback } from '@/lib/posts/client-actions'

/**
 * The token page's server actions. Phase 5, section 3.
 *
 * Thin on purpose: each one fixes the caller as the token from the URL and
 * hands over to the shared client actions, where the authorising happens.
 * The token is never read from form data or a request body - it comes from
 * the route the reviewer actually opened, so a crafted request cannot pair
 * one post's id with another post's link.
 */

export async function editHookByToken(
  token: string,
  postId: string,
  hook: string
): Promise<{ error?: string }> {
  const result = await editHook({ kind: 'token', token }, postId, hook)
  if (!result.error) revalidatePath(`/review/${token}`)
  return result
}

export async function leaveFeedbackByToken(
  token: string,
  postId: string,
  body: string
): Promise<{ error?: string }> {
  const result = await leaveFeedback({ kind: 'token', token }, postId, body)
  if (!result.error) revalidatePath(`/review/${token}`)
  return result
}

export async function approveByToken(token: string, postId: string): Promise<{ error?: string }> {
  const result = await approve({ kind: 'token', token }, postId)
  if (!result.error) revalidatePath(`/review/${token}`)
  return result
}
