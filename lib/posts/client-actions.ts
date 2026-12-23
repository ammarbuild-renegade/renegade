import { z } from 'zod'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { postByToken, type ReviewPost } from './review'

/**
 * The three things a client may do. Phase 5, section 4.
 *
 * Edit the hook, leave feedback, approve. There is no regenerate, and its
 * absence is a decision, not an omission: unbounded API spend on an account
 * we control but do not meter per client, and editorial control, because an
 * operator who is not the gatekeeper watches the voice drift. A client who
 * wants a different post leaves feedback and the operator decides.
 *
 * Both paths call these - the token page (section 3) and the logged-in
 * review screen (section 7) - so the rules live once. The caller is either
 * a token or a signed-in client user, and nothing else may call them: an
 * operator is refused here, because the operator already has their own
 * screen and their own actions.
 *
 * Writes go through the admin client after the caller is resolved, for the
 * same reason the token route does: there is no client update policy on
 * posts, deliberately. RLS cannot restrict an update to two columns, so a
 * client update policy would let a client rewrite the post itself through
 * the API. Authorising here and writing with the service role keeps the
 * grant exactly hook, feedback and approval - nothing wider.
 */

export type ReviewCaller = { kind: 'token'; token: string } | { kind: 'client' }

const PostId = z.string().uuid()
const Hook = z.string().trim().min(1, 'A hook cannot be empty.').max(300)
const FeedbackBody = z.string().trim().min(1, 'Feedback cannot be empty.').max(4000)

type Resolved = { post: ReviewPost; authorId: string | null }

/**
 * Who is calling, and which post they may act on.
 *
 * The token path identifies the post by the token alone; the postId is
 * checked against it rather than trusted, so a token for one post can
 * never be aimed at another. The client path reads the post through the
 * session, where RLS already limits a client to their own posts from
 * review onward, and then confirms the caller is that client's user - an
 * operator session can read the post too, and must not pass as the client.
 */
async function resolveCaller(
  caller: ReviewCaller,
  postId: string
): Promise<Resolved | { error: string }> {
  if (!PostId.safeParse(postId).success) {
    return { error: 'That post could not be found.' }
  }

  if (caller.kind === 'token') {
    const post = await postByToken(caller.token, createAdminClient())
    if (!post || post.id !== postId) {
      return { error: 'This review link is not valid. Ask for a new one.' }
    }
    return { post, authorId: null }
  }

  const supabase = await createClient()
  const { data: claims } = await supabase.auth.getClaims()
  const userId = claims?.claims?.sub
  if (!userId) return { error: 'You are not signed in.' }

  const { data: post } = await supabase
    .from('posts')
    .select('id, client_id, content, hook, status, client:clients(name)')
    .eq('id', postId)
    .maybeSingle()

  if (!post) return { error: 'That post could not be found.' }

  const { data: clientUser } = await supabase
    .from('client_users')
    .select('id')
    .eq('id', userId)
    .eq('client_id', post.client_id)
    .maybeSingle()

  if (!clientUser) return { error: 'That post could not be found.' }

  const client = Array.isArray(post.client) ? post.client[0] : post.client

  return {
    post: {
      id: post.id,
      clientId: post.client_id,
      content: post.content ?? '',
      hook: post.hook,
      status: post.status,
      clientName: client?.name ?? null,
    },
    authorId: userId,
  }
}

const NOT_OPEN = 'This post is no longer open for review.'

/**
 * The one line the client may change.
 *
 * The hook is the highest-leverage and most subjective line in the post,
 * and letting the client adjust it costs nothing. Conditional on the post
 * still being at review in the same statement, so a tab left open while
 * the operator pulls the post back cannot edit withdrawn text.
 */
export async function editHook(
  caller: ReviewCaller,
  postId: string,
  hook: string
): Promise<{ error?: string }> {
  const parsed = Hook.safeParse(hook)
  if (!parsed.success) return { error: parsed.error.issues[0].message }

  const resolved = await resolveCaller(caller, postId)
  if ('error' in resolved) return resolved
  if (resolved.post.status !== 'review') return { error: NOT_OPEN }

  const { data: updated, error } = await createAdminClient()
    .from('posts')
    .update({ hook: parsed.data, edited_at: new Date().toISOString() })
    .eq('id', postId)
    .eq('status', 'review')
    .select('id')
    .maybeSingle()

  if (error) return { error: 'The hook could not be saved. Try again.' }
  if (!updated) return { error: NOT_OPEN }
  return {}
}

/**
 * The client's words, recorded. Status does not change.
 *
 * That is the whole point: feedback is input to the operator, who decides
 * whether the post is revised, resent or approved as it stands. A feedback
 * row that moved the status would make the client the gatekeeper.
 */
export async function leaveFeedback(
  caller: ReviewCaller,
  postId: string,
  body: string
): Promise<{ error?: string }> {
  const parsed = FeedbackBody.safeParse(body)
  if (!parsed.success) return { error: parsed.error.issues[0].message }

  const resolved = await resolveCaller(caller, postId)
  if ('error' in resolved) return resolved
  if (resolved.post.status !== 'review') return { error: NOT_OPEN }

  const { error } = await createAdminClient().from('feedback').insert({
    client_id: resolved.post.clientId,
    post_id: postId,
    body: parsed.data,
    author_id: resolved.authorId,
  })

  if (error) return { error: 'Your feedback could not be saved. Try again.' }
  return {}
}

/**
 * Approve, from review only. Approving twice is a no-op, not an error.
 *
 * The conditional update is the guard: two tabs, or a double click, race
 * to set the same status and only the first writes approved_at. The
 * second finds the post already approved and reports success, because
 * from the client's side that is what happened.
 */
export async function approve(caller: ReviewCaller, postId: string): Promise<{ error?: string }> {
  const resolved = await resolveCaller(caller, postId)
  if ('error' in resolved) return resolved
  if (resolved.post.status === 'approved') return {}
  if (resolved.post.status !== 'review') return { error: NOT_OPEN }

  const { data: updated, error } = await createAdminClient()
    .from('posts')
    .update({ status: 'approved', approved_at: new Date().toISOString() })
    .eq('id', postId)
    .eq('status', 'review')
    .select('id')
    .maybeSingle()

  if (error) return { error: 'Approval could not be saved. Try again.' }
  if (!updated) {
    // Lost a race. If the winner was another approval, that is success.
    const again = await resolveCaller(caller, postId)
    if (!('error' in again) && again.post.status === 'approved') return {}
    return { error: NOT_OPEN }
  }
  return {}
}
