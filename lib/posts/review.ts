import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'

/**
 * The review token. Phase 5, section 2.
 *
 * A capability URL: whoever holds it can read one post and act on it, with no
 * account. That is a real grant, so the three rules it rests on live in one
 * module rather than at each call site - there is exactly one place where "is
 * this token still valid" is decided, and it is here.
 *
 * The statuses a client may see. The same list as the `posts` RLS policy from
 * migration 0006, deliberately: the token path and the logged-in path must
 * show the same client the same posts, or one of them is a disclosure the
 * other refuses.
 */
export const CLIENT_VISIBLE = ['review', 'approved', 'scheduled', 'published'] as const

/** A review link lasts a month. */
export const TOKEN_DAYS = 30

/** Statuses a post can be sent for review *from*. */
const SENDABLE = ['draft', 'qa'] as const

/**
 * 32 bytes of randomness, base64url.
 *
 * `crypto.randomUUID()` is not enough on its own: it is 122 bits, it is
 * formatted to be recognisable, and some implementations draw it from a
 * generator meant for uniqueness rather than secrecy. A token is a password
 * that travels in a URL and gets forwarded, logged and pasted into chat.
 */
export function newToken(): string {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  return Buffer.from(bytes).toString('base64url')
}

/**
 * Send a post for review, and mint the token in the same update.
 *
 * One statement, not two. The token, the timestamp and the status describe a
 * single event - a post that is `review` with no token is a review nobody can
 * open, and a post carrying a token that was never sent is a live public link
 * to a draft. Writing them together means neither state can exist.
 *
 * Re-sending mints a fresh token and the old link stops working. That is the
 * intended behaviour: a post pulled back to `draft` for a revision and sent
 * again is a new review, and the people who held the old link were looking at
 * text that no longer exists.
 */
export async function mintReviewToken(
  postId: string,
  db?: SupabaseClient,
  expectedStatus?: (typeof SENDABLE)[number]
): Promise<{ token: string } | { error: string }> {
  const supabase = db ?? (await createClient())

  const { data: post } = await supabase
    .from('posts')
    .select('id, status, client_id')
    .eq('id', postId)
    .maybeSingle()

  if (!post) return { error: 'That post no longer exists.' }

  if (expectedStatus && post.status !== expectedStatus) {
    return { error: 'That post was changed in another tab. Reload and try again.' }
  }

  const allowedFrom = expectedStatus ? [expectedStatus] : SENDABLE
  if (!(allowedFrom as readonly string[]).includes(post.status)) {
    return {
      error:
        post.status === 'review'
          ? 'That post is already with the client.'
          : `A ${post.status} post cannot be sent for review.`,
    }
  }

  const token = newToken()
  const now = new Date()
  const expires = new Date(now.getTime() + TOKEN_DAYS * 24 * 60 * 60 * 1000)

  // Conditional on the status we just read. Two operators pressing send at the
  // same moment would otherwise mint two tokens for one post, and the second
  // update would silently invalidate a link the first had already mailed.
  const { data: updated, error } = await supabase
    .from('posts')
    .update({
      status: 'review',
      review_token: token,
      review_requested_at: now.toISOString(),
      token_expires_at: expires.toISOString(),
    })
    .eq('id', postId)
    .in('status', allowedFrom)
    .select('id')
    .maybeSingle()

  if (error) return { error: `Could not send that post for review: ${error.message}` }
  if (!updated) return { error: 'That post was changed in another tab. Reload and try again.' }

  return { token }
}

export type ReviewPost = {
  id: string
  clientId: string
  content: string
  hook: string | null
  status: string
  clientName: string | null
}

/**
 * The post behind a token, or null.
 *
 * Checks the token, its expiry **and** the post's status, because any one of
 * the three failing means the link should not open. A token for a post that
 * has gone back to `draft` for a revision stops working until it is sent
 * again - the holder of that link was reading text the operator has since
 * withdrawn.
 *
 * Returns null for every failure rather than saying which one. The caller
 * renders one "this link is not valid" page: telling an anonymous caller that
 * a token is real but expired confirms the post exists, and that is the one
 * fact a stranger holding a guessed token should not get.
 *
 * Needs a client that can read without a session - the route this serves has
 * no authentication in front of it, so RLS has nobody to match. That makes
 * this function the gate, which is why the checks are here and not left to
 * the caller.
 */
export async function postByToken(token: string, db: SupabaseClient): Promise<ReviewPost | null> {
  if (!token || token.length < 32) return null

  const { data } = await db
    .from('posts')
    .select('id, client_id, content, hook, status, token_expires_at, client:clients(name)')
    .eq('review_token', token)
    .maybeSingle()

  if (!data) return null
  if (!(CLIENT_VISIBLE as readonly string[]).includes(data.status)) return null

  // No expiry is a token minted before this column existed, and a link with no
  // end is the thing section 2 exists to prevent. Treat it as expired.
  if (!data.token_expires_at) return null
  if (new Date(data.token_expires_at).getTime() <= Date.now()) return null

  const client = Array.isArray(data.client) ? data.client[0] : data.client

  return {
    id: data.id as string,
    clientId: data.client_id as string,
    content: (data.content as string) ?? '',
    hook: (data.hook as string | null) ?? null,
    status: data.status as string,
    clientName: client?.name ?? null,
  }
}
