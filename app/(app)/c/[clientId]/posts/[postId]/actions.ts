'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { generateHooks, setHook } from '@/lib/posts/hooks'
import { chooseDraft } from '@/lib/posts/write'
import {
  POST_STATUSES,
  transitionPostStatus as transitionStatus,
  type OperatorTargetStatus,
  type PostStatus,
} from '@/lib/posts/status'

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>

const Id = z.string().uuid()
const Status = z.enum(POST_STATUSES)
const OperatorTarget = z.enum(['qa', 'review', 'draft'])

/**
 * Returns a client scoped to the signed-in operator, or null.
 *
 * Same check as the applications queue and the interview screen: the
 * operators table, not just a signed-in session, because Phase 5 gives
 * clients logins of their own.
 */
async function requireOperator(): Promise<SupabaseServerClient | null> {
  const supabase = await createClient()
  const { data: claims } = await supabase.auth.getClaims()
  const operatorId = claims?.claims?.sub

  if (!operatorId) return null

  const { data: operator } = await supabase
    .from('operators')
    .select('id')
    .eq('id', operatorId)
    .maybeSingle()

  return operator ? supabase : null
}

/**
 * Record which of the two drafts the operator chose.
 *
 * chooseDraft copies the chosen text onto the post and leaves both draft
 * rows in place - the unchosen one is the measurement. Only after this
 * runs does the screen reveal which provider wrote which draft.
 */
export async function chooseDraftAction(
  clientId: string,
  postId: string,
  draftId: string
): Promise<{ error?: string }> {
  const supabase = await requireOperator()
  if (!supabase) return { error: 'You are not signed in as an operator.' }

  if (
    !Id.safeParse(clientId).success ||
    !Id.safeParse(postId).success ||
    !Id.safeParse(draftId).success
  ) {
    return { error: 'That draft could not be found.' }
  }

  const result = await chooseDraft(postId, draftId)
  if (result?.error) return { error: result.error }

  revalidatePath(`/c/${clientId}/posts/${postId}`)
  return {}
}

/**
 * Save the operator's edits to the chosen draft.
 *
 * Only while the post is still a draft. Once it moves to qa or review
 * (Phase 5), someone else may be reading it, and a silent edit under
 * them is how approved text stops being the text that was approved.
 */
export async function savePostContent(
  clientId: string,
  postId: string,
  content: string
): Promise<{ error?: string }> {
  const supabase = await requireOperator()
  if (!supabase) return { error: 'You are not signed in as an operator.' }

  if (!Id.safeParse(clientId).success || !Id.safeParse(postId).success) {
    return { error: 'That post could not be found.' }
  }

  const trimmed = content.trim()
  if (!trimmed) return { error: 'A post cannot be empty.' }

  const { data: post } = await supabase
    .from('posts')
    .select('status')
    .eq('id', postId)
    .eq('client_id', clientId)
    .maybeSingle()

  if (!post) return { error: 'That post could not be found.' }
  if (post.status !== 'draft') {
    return { error: `This post is ${post.status}, so it can no longer be edited here.` }
  }

  const { error } = await supabase
    .from('posts')
    .update({ content: trimmed, edited_at: new Date().toISOString() })
    .eq('id', postId)
    .eq('client_id', clientId)

  if (error) return { error: 'The post could not be saved. Try again.' }

  revalidatePath(`/c/${clientId}/posts/${postId}`)
  return {}
}

/**
 * Opening-line options for the chosen draft.
 *
 * Generation saves nothing; picking one is the separate call below.
 * The provider that wrote the options is not returned - the operator
 * picks a line, not a brand.
 */
export async function getHookOptions(
  postId: string
): Promise<{ hooks?: string[]; error?: string }> {
  const supabase = await requireOperator()
  if (!supabase) return { error: 'You are not signed in as an operator.' }

  if (!Id.safeParse(postId).success) return { error: 'That post could not be found.' }

  try {
    const { hooks } = await generateHooks(postId)
    return { hooks }
  } catch {
    return { error: 'Hook options could not be generated. Try again.' }
  }
}

/** Save the opening line the operator picked. */
export async function pickHook(
  clientId: string,
  postId: string,
  hook: string
): Promise<{ error?: string }> {
  const supabase = await requireOperator()
  if (!supabase) return { error: 'You are not signed in as an operator.' }

  if (!Id.safeParse(clientId).success || !Id.safeParse(postId).success) {
    return { error: 'That post could not be found.' }
  }

  const result = await setHook(postId, hook)
  if (result?.error) return { error: result.error }

  revalidatePath(`/c/${clientId}/posts/${postId}`)
  return {}
}

/** Move a post through the operator's review workflow. */
export async function transitionPostStatus(
  clientId: string,
  postId: string,
  expectedStatus: string,
  nextStatus: string
): Promise<{ status?: OperatorTargetStatus; reviewUrl?: string; error?: string }> {
  const supabase = await requireOperator()
  if (!supabase) return { error: 'You are not signed in as an operator.' }

  if (!Id.safeParse(clientId).success || !Id.safeParse(postId).success) {
    return { error: 'That post could not be found.' }
  }

  const expected = Status.safeParse(expectedStatus)
  const next = OperatorTarget.safeParse(nextStatus)
  if (!expected.success || !next.success) return { error: 'That status transition is invalid.' }

  const result = await transitionStatus(
    supabase,
    clientId,
    postId,
    expected.data as PostStatus,
    next.data
  )
  if ('error' in result) return result

  revalidatePath(`/c/${clientId}/posts/${postId}`)
  const reviewUrl = result.reviewToken
    ? `${(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/$/, '')}/review/${result.reviewToken}`
    : undefined

  return { status: result.status, reviewUrl }
}
