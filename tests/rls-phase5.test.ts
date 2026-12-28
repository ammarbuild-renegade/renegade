import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'
import { newToken, postByToken, TOKEN_DAYS } from '@/lib/posts/review'
import { transitionPostStatus } from '@/lib/posts/status'
import { hasLiveSupabase } from './live'

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co'
const PUBLISHABLE = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || 'placeholder'
const SECRET = process.env.SUPABASE_SECRET_KEY || 'placeholder'
const PASSWORD = 'test-password-not-secret'
const admin = createClient<Database>(URL, SECRET, { auth: { persistSession: false } })
const suffix = Date.now()

let operatorAId = ''
let operatorBId = ''
let clientAUserId = ''
let clientBUserId = ''
let clientAId = ''
let clientBId = ''
let feedbackId = ''
let reviewStatusPostId = ''
let draftStatusPostId = ''
let qaStatusPostId = ''
let approvedStatusPostId = ''
let scheduledStatusPostId = ''
let publishedStatusPostId = ''
let otherClientReviewPostId = ''
let draftToQaPostId = ''
let qaToReviewPostId = ''
let qaToDraftPostId = ''
let reviewToDraftPostId = ''
let invalidPostId = ''
let clientA: SupabaseClient<Database>
let clientB: SupabaseClient<Database>
let operatorA: SupabaseClient<Database>
let operatorB: SupabaseClient<Database>
let reviewToken = ''
let priorReviewToken = ''

async function makeUser(email: string, role: 'operator' | 'client_user') {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { role, full_name: email },
  })
  if (error) throw error
  return data.user.id
}

async function signedInAs(email: string) {
  const db = createClient<Database>(URL, PUBLISHABLE, { auth: { persistSession: false } })
  const { error } = await db.auth.signInWithPassword({ email, password: PASSWORD })
  if (error) throw error
  return db
}

async function insertPost(
  clientId: string,
  status: string,
  extras: { review_token?: string; token_expires_at?: string } = {}
) {
  const { data, error } = await admin
    .from('posts')
    .insert({ client_id: clientId, content: `Phase 5 test post at ${status}.`, status, ...extras })
    .select('id')
    .single()
  if (error) throw error
  return data.id
}

beforeAll(async () => {
  if (!hasLiveSupabase()) return

  const operatorAEmail = `phase5-operator-a-${suffix}@example.com`
  const operatorBEmail = `phase5-operator-b-${suffix}@example.com`
  const clientAEmail = `phase5-client-a-${suffix}@example.com`
  const clientBEmail = `phase5-client-b-${suffix}@example.com`
  operatorAId = await makeUser(operatorAEmail, 'operator')
  operatorBId = await makeUser(operatorBEmail, 'operator')
  clientAUserId = await makeUser(clientAEmail, 'client_user')
  clientBUserId = await makeUser(clientBEmail, 'client_user')

  const { data: clientAData, error: clientAError } = await admin
    .from('clients')
    .insert({ operator_id: operatorAId, name: 'Phase 5 client A', company: 'Test A' })
    .select('id')
    .single()
  if (clientAError) throw clientAError
  clientAId = clientAData.id

  const { data: clientBData, error: clientBError } = await admin
    .from('clients')
    .insert({ operator_id: operatorBId, name: 'Phase 5 client B', company: 'Test B' })
    .select('id')
    .single()
  if (clientBError) throw clientBError
  clientBId = clientBData.id

  const { error: memberError } = await admin.from('client_users').insert([
    { id: clientAUserId, client_id: clientAId, email: clientAEmail },
    { id: clientBUserId, client_id: clientBId, email: clientBEmail },
  ])
  if (memberError) throw memberError

  reviewToken = newToken()
  const future = new Date(Date.now() + TOKEN_DAYS * 24 * 60 * 60 * 1000).toISOString()
  draftStatusPostId = await insertPost(clientAId, 'draft')
  qaStatusPostId = await insertPost(clientAId, 'qa')
  reviewStatusPostId = await insertPost(clientAId, 'review', {
    review_token: reviewToken,
    token_expires_at: future,
  })
  approvedStatusPostId = await insertPost(clientAId, 'approved')
  scheduledStatusPostId = await insertPost(clientAId, 'scheduled')
  publishedStatusPostId = await insertPost(clientAId, 'published')
  otherClientReviewPostId = await insertPost(clientBId, 'review', {
    review_token: newToken(),
    token_expires_at: future,
  })
  draftToQaPostId = await insertPost(clientAId, 'draft')
  qaToReviewPostId = await insertPost(clientAId, 'qa')
  qaToDraftPostId = await insertPost(clientAId, 'qa')
  reviewToDraftPostId = await insertPost(clientAId, 'review', {
    review_token: newToken(),
    token_expires_at: future,
  })
  invalidPostId = await insertPost(clientAId, 'draft')

  priorReviewToken = newToken()
  const { error: tokenError } = await admin
    .from('posts')
    .update({ review_token: priorReviewToken, token_expires_at: future })
    .eq('id', reviewToDraftPostId)
  if (tokenError) throw tokenError

  const { error: chosenError } = await admin.from('post_drafts').insert({
    client_id: clientAId,
    post_id: reviewToDraftPostId,
    provider: 'openai',
    model: 'phase5-test',
    content: 'The selected draft must remain selected.',
    chosen: true,
  })
  if (chosenError) throw chosenError

  const { data: feedback, error: feedbackError } = await admin
    .from('feedback')
    .insert({
      client_id: clientAId,
      post_id: reviewStatusPostId,
      body: 'Existing feedback for RLS checks.',
      author_id: clientAUserId,
    })
    .select('id')
    .single()
  if (feedbackError) throw feedbackError
  feedbackId = feedback.id

  operatorA = await signedInAs(operatorAEmail)
  operatorB = await signedInAs(operatorBEmail)
  clientA = await signedInAs(clientAEmail)
  clientB = await signedInAs(clientBEmail)
}, 60000)

afterAll(async () => {
  if (!hasLiveSupabase()) return
  if (clientAId) await admin.from('clients').delete().eq('id', clientAId)
  if (clientBId) await admin.from('clients').delete().eq('id', clientBId)
  if (clientAUserId) await admin.auth.admin.deleteUser(clientAUserId)
  if (clientBUserId) await admin.auth.admin.deleteUser(clientBUserId)
  if (operatorAId) await admin.auth.admin.deleteUser(operatorAId)
  if (operatorBId) await admin.auth.admin.deleteUser(operatorBId)
}, 60000)

describe.skipIf(!hasLiveSupabase())('Phase 5 feedback RLS', () => {
  it('lets operator A manage feedback for their own client', async () => {
    const { data, error } = await operatorA.from('feedback').select('id').eq('id', feedbackId)
    expect(error).toBeNull()
    expect(data).toHaveLength(1)

    const { data: inserted, error: insertError } = await operatorA
      .from('feedback')
      .insert({ client_id: clientAId, post_id: reviewStatusPostId, body: 'Operator note.' })
      .select('id')
      .single()
    expect(insertError).toBeNull()
    const insertedId = inserted!.id

    const { error: updateError } = await operatorA
      .from('feedback')
      .update({ body: 'Updated operator note.' })
      .eq('id', insertedId)
    expect(updateError).toBeNull()
    const { error: deleteError } = await operatorA.from('feedback').delete().eq('id', insertedId)
    expect(deleteError).toBeNull()
  })

  it('blocks operator B from another operator feedback', async () => {
    const { data, error } = await operatorB.from('feedback').select('id')
    expect(error).toBeNull()
    expect(data).toHaveLength(0)
    const { error: insertError } = await operatorB
      .from('feedback')
      .insert({ client_id: clientAId, post_id: reviewStatusPostId, body: 'Planted by B.' })
    expect(insertError).not.toBeNull()
    await operatorB.from('feedback').update({ body: 'Changed by B.' }).eq('id', feedbackId)
    await operatorB.from('feedback').delete().eq('id', feedbackId)
    const { data: remains } = await admin.from('feedback').select('id').eq('id', feedbackId)
    expect(remains).toHaveLength(1)
  })

  it('allows feedback on review and refuses feedback on draft', async () => {
    const { data: visible, error: readError } = await clientA
      .from('feedback')
      .select('id')
      .eq('id', feedbackId)
    expect(readError).toBeNull()
    expect(visible).toHaveLength(1)

    const { error: reviewError } = await clientA.from('feedback').insert({
      client_id: clientAId,
      post_id: reviewStatusPostId,
      body: 'Allowed review feedback.',
      author_id: clientAUserId,
    })
    expect(reviewError).toBeNull()

    const { error: draftError } = await clientA.from('feedback').insert({
      client_id: clientAId,
      post_id: draftStatusPostId,
      body: 'Refused draft feedback.',
      author_id: clientAUserId,
    })
    expect(draftError).not.toBeNull()
  })

  it('keeps client feedback scoped to the signed-in client', async () => {
    const { data, error } = await clientB.from('feedback').select('id')
    expect(error).toBeNull()
    expect(data).toHaveLength(0)
  })
})

describe.skipIf(!hasLiveSupabase())('Phase 5 client post RLS', () => {
  it.each([
    ['draft', false, () => draftStatusPostId],
    ['qa', false, () => qaStatusPostId],
    ['review', true, () => reviewStatusPostId],
    ['approved', true, () => approvedStatusPostId],
    ['scheduled', true, () => scheduledStatusPostId],
    ['published', true, () => publishedStatusPostId],
  ])('applies post visibility for %s', async (_status, visible, getId) => {
    const { data, error } = await clientA.from('posts').select('id').eq('id', getId())
    expect(error).toBeNull()
    expect(data).toHaveLength(visible ? 1 : 0)
  })

  it('does not expose posts belonging to another client', async () => {
    const { data: aRows, error: aError } = await clientA.from('posts').select('id, client_id')
    expect(aError).toBeNull()
    expect(aRows?.every((row) => row.client_id === clientAId)).toBe(true)
    expect(aRows?.some((row) => row.id === otherClientReviewPostId)).toBe(false)

    const { data: bRows, error: bError } = await clientB.from('posts').select('id, client_id')
    expect(bError).toBeNull()
    expect(bRows?.every((row) => row.client_id === clientBId)).toBe(true)
    expect(bRows?.some((row) => row.id === reviewStatusPostId)).toBe(false)
  })
})

describe.skipIf(!hasLiveSupabase())('Phase 5 token isolation', () => {
  it('returns only the intended post for each token', async () => {
    const intended = await postByToken(reviewToken, admin)
    expect(intended?.id).toBe(reviewStatusPostId)
    expect(intended?.clientId).toBe(clientAId)
    expect(await postByToken(`${reviewToken}x`, admin)).toBeNull()

    const { data: otherRow } = await admin
      .from('posts')
      .select('review_token')
      .eq('id', otherClientReviewPostId)
      .single()
    const other = await postByToken(otherRow!.review_token!, admin)
    expect(other?.id).toBe(otherClientReviewPostId)
    expect(other?.id).not.toBe(intended?.id)
    expect(other?.clientId).toBe(clientBId)
  })
})

describe.skipIf(!hasLiveSupabase())('Phase 5 operator status transitions', () => {
  it('moves draft to QA without creating a token', async () => {
    expect(
      await transitionPostStatus(operatorA, clientAId, draftToQaPostId, 'draft', 'qa')
    ).toEqual({
      status: 'qa',
    })
    const { data } = await admin
      .from('posts')
      .select('status, review_token, review_requested_at')
      .eq('id', draftToQaPostId)
      .single()
    expect(data).toMatchObject({ status: 'qa', review_token: null, review_requested_at: null })
  })

  it('moves QA to review and creates a fresh 30-day token', async () => {
    const before = Date.now()
    const result = await transitionPostStatus(
      operatorA,
      clientAId,
      qaToReviewPostId,
      'qa',
      'review'
    )
    const after = Date.now()
    if ('error' in result) throw new Error(result.error)
    expect(result.status).toBe('review')
    if (!result.reviewToken) throw new Error('The review transition did not return a token.')

    const { data } = await admin
      .from('posts')
      .select('status, review_token, review_requested_at, token_expires_at')
      .eq('id', qaToReviewPostId)
      .single()
    expect(data?.status).toBe('review')
    expect(data?.review_token).toBe(result.reviewToken)
    expect(result.reviewToken).toHaveLength(43)
    expect(new Date(data!.review_requested_at!).getTime()).toBeGreaterThanOrEqual(before)
    expect(new Date(data!.review_requested_at!).getTime()).toBeLessThanOrEqual(after)
    expect(
      new Date(data!.token_expires_at!).getTime() - new Date(data!.review_requested_at!).getTime()
    ).toBe(TOKEN_DAYS * 24 * 60 * 60 * 1000)
  })

  it('moves QA back to draft without creating a token', async () => {
    expect(
      await transitionPostStatus(operatorA, clientAId, qaToDraftPostId, 'qa', 'draft')
    ).toEqual({
      status: 'draft',
    })
    const { data } = await admin
      .from('posts')
      .select('status, review_token, review_requested_at, token_expires_at')
      .eq('id', qaToDraftPostId)
      .single()
    expect(data).toMatchObject({
      status: 'draft',
      review_token: null,
      review_requested_at: null,
      token_expires_at: null,
    })
  })

  it('revokes the review token when returning to draft and keeps chosen unchanged', async () => {
    const result = await transitionPostStatus(
      operatorA,
      clientAId,
      reviewToDraftPostId,
      'review',
      'draft'
    )
    expect(result).toEqual({ status: 'draft' })
    const { data: post } = await admin
      .from('posts')
      .select('status, review_token, review_requested_at, token_expires_at')
      .eq('id', reviewToDraftPostId)
      .single()
    expect(post).toMatchObject({
      status: 'draft',
      review_token: null,
      review_requested_at: null,
      token_expires_at: null,
    })
    expect(await postByToken(priorReviewToken, admin)).toBeNull()
    const { data: chosen } = await admin
      .from('post_drafts')
      .select('chosen')
      .eq('post_id', reviewToDraftPostId)
      .single()
    expect(chosen?.chosen).toBe(true)
  })

  it('rejects invalid and stale transitions', async () => {
    const invalid = await transitionPostStatus(
      operatorA,
      clientAId,
      invalidPostId,
      'draft',
      'review'
    )
    expect('error' in invalid).toBe(true)
    const stale = await transitionPostStatus(operatorA, clientAId, draftToQaPostId, 'draft', 'qa')
    expect('error' in stale).toBe(true)
  })

  it('blocks another operator and a client user from transitioning the post', async () => {
    const otherOperator = await transitionPostStatus(
      operatorB,
      clientAId,
      invalidPostId,
      'draft',
      'qa'
    )
    expect('error' in otherOperator).toBe(true)

    const clientAttempt = await transitionPostStatus(
      clientA,
      clientAId,
      reviewStatusPostId,
      'review',
      'draft'
    )
    expect('error' in clientAttempt).toBe(true)
    const { data } = await admin
      .from('posts')
      .select('status')
      .eq('id', reviewStatusPostId)
      .single()
    expect(data?.status).toBe('review')
  })
})
