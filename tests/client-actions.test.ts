import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'
import { newToken, TOKEN_DAYS } from '@/lib/posts/review'
import { hasLiveSupabase } from './live'

/**
 * Authorisation for the three client actions. Phase 5, section 4, issue #58.
 *
 * lib/posts/client-actions.ts is the boundary for everything an
 * unauthenticated reviewer can do, and it had no tests of its own. The RLS
 * suite covers the database layer, and the actions were probed by hand when
 * section 4 was reviewed, but neither of those fails in CI when somebody
 * refactors resolveCaller. These do.
 *
 * Against real rows, not mocks. The thing under test is a decision made from
 * a token, an expiry and a status that all live in Postgres, and a mocked
 * client would only assert that the code calls the functions it calls.
 *
 * The client path needs lib/supabase/server's createClient, which throws
 * outside a request scope, so it is mocked to hand back a real signed-in
 * client. That keeps the session real - RLS still evaluates - while standing
 * in for the cookie jar a server action would have.
 */

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co'
const PUBLISHABLE = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || 'placeholder'
const SECRET = process.env.SUPABASE_SECRET_KEY || 'placeholder'
const PASSWORD = 'test-password-not-secret'

const admin = createClient<Database>(URL, SECRET, { auth: { persistSession: false } })
const suffix = Date.now()

/** Swapped per test to choose whose session the client path sees. */
let sessionClient: SupabaseClient<Database> | null = null

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => {
    if (!sessionClient) throw new Error('no session set for this test')
    return sessionClient
  },
}))

const { approve, editHook, leaveFeedback } = await import('@/lib/posts/client-actions')

let operatorId = ''
let clientAId = ''
let clientBId = ''
let clientAUserId = ''
let clientBUserId = ''

let postA = '' // clientA, at review, with a token
let postB = '' // clientA, at review, with its own token
let draftPost = '' // clientA, pulled back to draft
let approvedPost = '' // clientA, already approved
let expiredPost = '' // clientA, at review, token already expired

let tokenA = ''
let tokenB = ''
let expiredToken = ''

async function makeUser(email: string, role: 'operator' | 'client_user') {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { role },
  })
  if (error) throw error
  return data.user.id
}

async function signedInAs(email: string) {
  const c = createClient<Database>(URL, PUBLISHABLE, { auth: { persistSession: false } })
  const { error } = await c.auth.signInWithPassword({ email, password: PASSWORD })
  if (error) throw error
  return c
}

type PostInsert = Database['public']['Tables']['posts']['Insert']

async function makePost(clientId: string, status: string, token?: string, expiresInDays?: number) {
  const row: PostInsert = { client_id: clientId, content: 'A post.', status }
  if (token) {
    row.review_token = token
    row.review_requested_at = new Date().toISOString()
    row.token_expires_at = new Date(
      Date.now() + (expiresInDays ?? TOKEN_DAYS) * 86_400_000
    ).toISOString()
  }
  const { data, error } = await admin.from('posts').insert(row).select('id').single()
  if (error) throw error
  return data.id
}

async function statusOf(postId: string) {
  const { data } = await admin
    .from('posts')
    .select('status, approved_at, hook')
    .eq('id', postId)
    .single()
  return data!
}

describe.runIf(hasLiveSupabase())('The three client actions authorise their caller', () => {
  beforeAll(async () => {
    operatorId = await makeUser(`ca-op-${suffix}@example.com`, 'operator')

    const { data: a } = await admin
      .from('clients')
      .insert({ name: `CA Client A ${suffix}`, operator_id: operatorId, status: 'active' })
      .select('id')
      .single()
    const { data: b } = await admin
      .from('clients')
      .insert({ name: `CA Client B ${suffix}`, operator_id: operatorId, status: 'active' })
      .select('id')
      .single()
    clientAId = a!.id
    clientBId = b!.id

    clientAUserId = await makeUser(`ca-user-a-${suffix}@example.com`, 'client_user')
    clientBUserId = await makeUser(`ca-user-b-${suffix}@example.com`, 'client_user')
    await admin.from('client_users').insert([
      { id: clientAUserId, client_id: clientAId, email: `ca-user-a-${suffix}@example.com` },
      { id: clientBUserId, client_id: clientBId, email: `ca-user-b-${suffix}@example.com` },
    ])

    tokenA = newToken()
    tokenB = newToken()
    expiredToken = newToken()

    postA = await makePost(clientAId, 'review', tokenA)
    postB = await makePost(clientAId, 'review', tokenB)
    draftPost = await makePost(clientAId, 'draft')
    approvedPost = await makePost(clientAId, 'approved')
    expiredPost = await makePost(clientAId, 'review', expiredToken, -1)
  }, 90_000)

  afterAll(async () => {
    if (clientAId) await admin.from('clients').delete().eq('id', clientAId)
    if (clientBId) await admin.from('clients').delete().eq('id', clientBId)
    for (const id of [clientAUserId, clientBUserId, operatorId]) {
      if (id) await admin.auth.admin.deleteUser(id)
    }
  }, 90_000)

  describe('the token path', () => {
    it('a token for post A cannot act on post B - the reason resolveCaller exists', async () => {
      const caller = { kind: 'token', token: tokenA } as const

      const hook = await editHook(caller, postB, 'Aimed at the wrong post.')
      const feedback = await leaveFeedback(caller, postB, 'Aimed at the wrong post.')
      const approval = await approve(caller, postB)

      expect(hook.error).toBeTruthy()
      expect(feedback.error).toBeTruthy()
      expect(approval.error).toBeTruthy()

      // and post B is untouched
      const after = await statusOf(postB)
      expect(after.status).toBe('review')
      expect(after.hook).toBeNull()
      expect(after.approved_at).toBeNull()
    })

    it('a fabricated token of the right length does nothing', async () => {
      const caller = { kind: 'token', token: newToken() } as const
      expect((await approve(caller, postA)).error).toBeTruthy()
      expect((await statusOf(postA)).status).toBe('review')
    })

    it('a non-UUID postId is refused', async () => {
      const caller = { kind: 'token', token: tokenA } as const
      expect((await editHook(caller, 'not-a-uuid', 'x')).error).toBeTruthy()
      expect((await approve(caller, 'not-a-uuid')).error).toBeTruthy()
    })

    it('an expired token cannot act', async () => {
      const caller = { kind: 'token', token: expiredToken } as const
      expect((await approve(caller, expiredPost)).error).toBeTruthy()
      expect((await statusOf(expiredPost)).status).toBe('review')
    })

    it('a post pulled back to draft cannot be acted on', async () => {
      const token = newToken()
      await admin.from('posts').update({ review_token: token }).eq('id', draftPost)
      const caller = { kind: 'token', token } as const
      expect((await approve(caller, draftPost)).error).toBeTruthy()
      expect((await statusOf(draftPost)).status).toBe('draft')
    })

    it('hook and feedback are both refused after approval', async () => {
      const token = newToken()
      await admin
        .from('posts')
        .update({
          review_token: token,
          token_expires_at: new Date(Date.now() + TOKEN_DAYS * 86_400_000).toISOString(),
        })
        .eq('id', approvedPost)
      const caller = { kind: 'token', token } as const

      expect((await editHook(caller, approvedPost, 'Too late.')).error).toBeTruthy()
      expect((await leaveFeedback(caller, approvedPost, 'Too late.')).error).toBeTruthy()
      expect((await statusOf(approvedPost)).hook).toBeNull()
    })

    it('feedback stores with author_id null and the right client_id, and does not move the status', async () => {
      const caller = { kind: 'token', token: tokenA } as const
      const result = await leaveFeedback(caller, postA, 'A note from the token path.')
      expect(result.error).toBeUndefined()

      const { data } = await admin
        .from('feedback')
        .select('author_id, client_id, body')
        .eq('post_id', postA)
        .single()

      expect(data!.author_id).toBeNull()
      expect(data!.client_id).toBe(clientAId)
      expect((await statusOf(postA)).status).toBe('review')
    })

    it('approves, and approving twice is a no-op rather than an error', async () => {
      const caller = { kind: 'token', token: tokenA } as const

      expect((await approve(caller, postA)).error).toBeUndefined()
      const first = await statusOf(postA)
      expect(first.status).toBe('approved')
      expect(first.approved_at).not.toBeNull()

      expect((await approve(caller, postA)).error).toBeUndefined()
      expect((await statusOf(postA)).approved_at).toBe(first.approved_at)
    })
  })

  describe('the signed-in client path', () => {
    it("another client's user cannot act on this post", async () => {
      sessionClient = await signedInAs(`ca-user-b-${suffix}@example.com`)
      const caller = { kind: 'client' } as const

      expect((await editHook(caller, postB, 'Not yours.')).error).toBeTruthy()
      expect((await approve(caller, postB)).error).toBeTruthy()
      expect((await statusOf(postB)).status).toBe('review')
    })

    it('an operator session is refused, because an operator is not the client', async () => {
      sessionClient = await signedInAs(`ca-op-${suffix}@example.com`)
      expect((await approve({ kind: 'client' }, postB)).error).toBeTruthy()
      expect((await statusOf(postB)).status).toBe('review')
    })

    it('the right client user edits the hook, and feedback records who wrote it', async () => {
      sessionClient = await signedInAs(`ca-user-a-${suffix}@example.com`)
      const caller = { kind: 'client' } as const

      expect((await editHook(caller, postB, 'A line the client preferred.')).error).toBeUndefined()
      expect((await statusOf(postB)).hook).toBe('A line the client preferred.')

      expect((await leaveFeedback(caller, postB, 'From the portal.')).error).toBeUndefined()
      const { data } = await admin
        .from('feedback')
        .select('author_id')
        .eq('post_id', postB)
        .single()
      expect(data!.author_id).toBe(clientAUserId)
    })

    it('a signed-out caller is refused', async () => {
      sessionClient = createClient<Database>(URL, PUBLISHABLE, { auth: { persistSession: false } })
      expect((await approve({ kind: 'client' }, postB)).error).toBeTruthy()
      expect((await statusOf(postB)).status).toBe('review')
    })
  })

  describe('input validation', () => {
    it('an empty hook and empty feedback are refused before anything is written', async () => {
      const caller = { kind: 'token', token: tokenB } as const
      expect((await editHook(caller, postB, '   ')).error).toBeTruthy()
      expect((await leaveFeedback(caller, postB, '   ')).error).toBeTruthy()
    })
  })
})
