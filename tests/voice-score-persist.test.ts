/**
 * scoreAndPersist. Phase 6 section 2.
 *
 * Against a real database, because the two claims worth making here are both
 * claims about the database: that a reference post cannot reach the scorer,
 * and that a failed score leaves no row. Neither can be asserted against a
 * mocked client - the first is a query, the second is the absence of a write.
 *
 * Only the model call is mocked. It is the one part that costs money and the
 * one part whose output we are not testing.
 */

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'
import { hasLiveSupabase, skipReason } from './live'

const { judgement } = vi.hoisted(() => ({
  judgement: {
    value: null as null | { score: number; evidence: string },
    fail: false,
  },
}))

vi.mock('@/lib/scoring/voice-model', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/scoring/voice-model')>()
  return {
    ...actual,
    scoreModelDimension: async () => {
      if (judgement.fail) throw new Error('Simulated scoring outage.')
      return {
        dimension: {
          name: 'voice-judgement',
          score: judgement.value?.score ?? 0.8,
          weight: actual.MODEL_DIMENSION_WEIGHT,
          method: 'model' as const,
          evidence: judgement.value?.evidence ?? 'Reads as the same person.',
        },
        model: 'judge-model-1',
      }
    },
  }
})

const { scoreAndPersist } = await import('@/lib/scoring/persist')

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co'
const SECRET = process.env.SUPABASE_SECRET_KEY || 'placeholder'
const admin = createClient<Database>(URL, SECRET, { auth: { persistSession: false } })
const suffix = Date.now()

const OWN_POSTS = [
  'We lost the deal. Here is what I got wrong, and what I would do again.',
  'Most agencies sell process. Clients buy outcomes. Price accordingly.',
  'Three years in, the hardest part is still saying no to good-fit work.',
  'Hired slow this quarter. It cost us revenue and it was still correct.',
  'Our churn is 4%. That number is the only slide I would defend.',
]
const ADMIRED_POST =
  'Unpopular opinion: most founders are one systems upgrade away from ten times the output.'

let operatorId = ''
let clientId = ''
let postId = ''
let draftId = ''
let admiredId = ''
let noCardClientId = ''
let db: SupabaseClient<Database>

beforeAll(async () => {
  if (!hasLiveSupabase()) return
  db = admin

  const { data: op, error: opError } = await admin.auth.admin.createUser({
    email: `vs-persist-op-${suffix}@example.com`,
    password: 'test-password-not-secret',
    email_confirm: true,
    user_metadata: { role: 'operator', full_name: 'Persist Test Operator' },
  })
  if (opError) throw opError
  operatorId = op.user.id

  const { data: client } = await admin
    .from('clients')
    .insert({ operator_id: operatorId, name: 'Persist Test', company: 'Test Co' })
    .select('id')
    .single()
  clientId = client!.id

  const { data: noCard } = await admin
    .from('clients')
    .insert({ operator_id: operatorId, name: 'No Card', company: 'Test Co' })
    .select('id')
    .single()
  noCardClientId = noCard!.id

  // The client's own posts, which are what a gold set is.
  const { data: own } = await admin
    .from('source_documents')
    .insert(OWN_POSTS.map((content) => ({ client_id: clientId, type: 'past_post', content })))
    .select('id')

  // A post by a creator the client admires. CLAUDE.md: never in the gold set.
  const { data: admired } = await admin
    .from('source_documents')
    .insert({ client_id: clientId, type: 'reference_post', content: ADMIRED_POST })
    .select('id')
    .single()
  admiredId = admired!.id

  // Deliberately poisoned: the admired post's id is in gold_set_ids, which is
  // exactly the mistake the type filter in loadGoldSet exists to survive.
  await admin.from('voice_cards').insert({
    client_id: clientId,
    sketch: 'Direct. Confident. Self-deprecates before he authority-flexes.',
    gold_set_ids: [...own!.map((d) => d.id), admiredId],
    post_length_pref: '80-350',
    emoji_policy: 'none',
  })

  const { data: post } = await admin
    .from('posts')
    .insert({ client_id: clientId, content: 'We lost a deal last week.', status: 'draft' })
    .select('id')
    .single()
  postId = post!.id

  const { data: draft } = await admin
    .from('post_drafts')
    .insert({
      client_id: clientId,
      post_id: postId,
      provider: 'claude',
      model: 'claude-test',
      content: 'We lost a deal last week. Here is the part I got wrong.',
    })
    .select('id')
    .single()
  draftId = draft!.id
})

afterAll(async () => {
  if (!hasLiveSupabase()) return
  if (clientId) await admin.from('clients').delete().eq('id', clientId)
  if (noCardClientId) await admin.from('clients').delete().eq('id', noCardClientId)
  if (operatorId) await admin.auth.admin.deleteUser(operatorId)
})

describe.skipIf(!hasLiveSupabase())(`scoreAndPersist (${skipReason()})`, () => {
  it('writes exactly one row, with all six dimensions', async () => {
    judgement.fail = false
    const result = await scoreAndPersist({
      postId,
      clientId,
      draftId,
      text: 'We lost a deal last week. Here is the part I got wrong.',
      writtenBy: 'claude',
      db,
    })

    const { data: rows } = await admin.from('voice_scores').select('*').eq('id', result.id)
    expect(rows).toHaveLength(1)

    const row = rows![0]
    const dimensions = row.dimensions as { name: string; method: string }[]
    expect(dimensions).toHaveLength(6)
    expect(dimensions.filter((d) => d.method === 'computed')).toHaveLength(5)
    expect(dimensions.filter((d) => d.method === 'model')).toHaveLength(1)
  })

  it('never lets a reference post into the gold set, even when its id is in gold_set_ids', async () => {
    judgement.fail = false
    const result = await scoreAndPersist({
      postId,
      clientId,
      text: 'We lost a deal last week.',
      writtenBy: 'claude',
      db,
    })

    // gold_set_ids holds six ids. Only the five past_post rows are the client's
    // own writing, and only those may be compared against.
    expect(result.goldSetSize).toBe(5)
    expect(result.coldStart).toBe(false)
  })

  it('records the cross-model rule on the row, so it can be audited', async () => {
    judgement.fail = false
    const result = await scoreAndPersist({
      postId,
      clientId,
      text: 'We lost a deal last week.',
      writtenBy: 'claude',
      db,
    })

    const { data: row } = await admin
      .from('voice_scores')
      .select('scored_by, written_by, scoring_model')
      .eq('id', result.id)
      .single()

    expect(row!.written_by).toBe('claude')
    expect(row!.scored_by).toBe('openai')
    expect(row!.scored_by).not.toBe(row!.written_by)
    expect(row!.scoring_model).toBe('judge-model-1')
  })

  it('stores a composite the database accepts and the dimensions explain', async () => {
    judgement.fail = false
    const result = await scoreAndPersist({
      postId,
      clientId,
      text: 'We lost a deal last week. Here is the part I got wrong.',
      writtenBy: 'openai',
      db,
    })

    expect(result.composite).toBeGreaterThanOrEqual(0)
    expect(result.composite).toBeLessThanOrEqual(1)

    const { data: row } = await admin
      .from('voice_scores')
      .select('composite')
      .eq('id', result.id)
      .single()
    expect(Number(row!.composite)).toBeCloseTo(result.composite, 3)
  })

  it('writes no row when the model call fails', async () => {
    const { count: before } = await admin
      .from('voice_scores')
      .select('*', { count: 'exact', head: true })
      .eq('client_id', clientId)

    judgement.fail = true
    await expect(
      scoreAndPersist({ postId, clientId, text: 'anything', writtenBy: 'claude', db })
    ).rejects.toThrow('Simulated scoring outage.')

    const { count: after } = await admin
      .from('voice_scores')
      .select('*', { count: 'exact', head: true })
      .eq('client_id', clientId)

    expect(after).toBe(before)
    judgement.fail = false
  })

  it('refuses to score a client with no Voice Card rather than scoring against nothing', async () => {
    judgement.fail = false
    await expect(
      scoreAndPersist({ postId, clientId: noCardClientId, text: 'anything', db })
    ).rejects.toThrow(/No Voice Card/)
  })

  it('records the draft it scored, so both drafts stay distinguishable', async () => {
    judgement.fail = false
    const result = await scoreAndPersist({
      postId,
      clientId,
      draftId,
      text: 'We lost a deal last week.',
      writtenBy: 'claude',
      db,
    })

    const { data: row } = await admin
      .from('voice_scores')
      .select('draft_id')
      .eq('id', result.id)
      .single()
    expect(row!.draft_id).toBe(draftId)
  })
})
