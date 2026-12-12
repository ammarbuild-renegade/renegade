import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'
import { hasLiveSupabase } from './live'
import { createClient } from '@supabase/supabase-js'

/**
 * Phase 2's intake path, the parts that only break silently.
 *
 * Everything here is a decision from PHASE-2-BUILD section 0 made executable.
 * None of it is visible in the UI when it regresses: an application that
 * vanished because scoring threw looks exactly like an application nobody
 * sent, and a token that stopped expiring looks exactly like a token that
 * works.
 */

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const SECRET = process.env.SUPABASE_SECRET_KEY!

/** Admin client - bypasses every security rule. Test setup only. */
const admin = createClient(URL, SECRET, { auth: { persistSession: false } })

/**
 * Two mocks, both hoisted above the imports by vitest.
 *
 * `after` normally hands work to the runtime to run once the response is
 * sent, and calling it outside a real request would throw here. Collecting
 * the callbacks instead lets the test run them deliberately, so "the scoring
 * ran and threw" is an observed fact rather than a race.
 */
const { afterCallbacks } = vi.hoisted(() => ({
  afterCallbacks: [] as (() => Promise<void> | void)[],
}))

vi.mock('next/server', async (importOriginal) => {
  const actual = await importOriginal<typeof import('next/server')>()
  return {
    ...actual,
    after: (fn: () => Promise<void> | void) => {
      afterCallbacks.push(fn)
    },
  }
})

vi.mock('@/lib/scoring/fit', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/scoring/fit')>()
  return {
    ...actual,
    // markScoringFailed stays real: the retry button in the operator queue
    // keys off scored_at, so a test that mocked it away would prove the row
    // survived without proving the operator can do anything about it.
    scoreApplication: async () => {
      throw new Error('Simulated provider outage.')
    },
  }
})

import { POST } from '@/app/api/apply/route'
import { checkToken } from '@/lib/onboarding/token'

const applicantEmail = `intake-${Date.now()}@example.com`
const operatorEmail = `intake-op-${Date.now()}@example.com`
let applicationId = ''
let operatorId = ''
let clientId = ''

const expiredToken = `expired-${Date.now()}`
const usedToken = `used-${Date.now()}`
const usedAndExpiredToken = `used-expired-${Date.now()}`

const PAST = new Date(Date.now() - 60_000).toISOString()
const FUTURE = new Date(Date.now() + 60 * 60_000).toISOString()

beforeAll(async () => {
  // Every suite in this file is skipped without a live database, but a
  // file-level hook runs anyway. Nothing below works against a placeholder.
  if (!hasLiveSupabase()) return
  // A client needs an owning operator - the tokens have to hang off a real
  // row, because checkToken returns the client_id and the test asserts it.
  const { data: user, error: userError } = await admin.auth.admin.createUser({
    email: operatorEmail,
    password: 'test-password-not-secret',
    email_confirm: true,
    user_metadata: { role: 'operator', full_name: operatorEmail },
  })
  if (userError) throw userError
  operatorId = user.user.id

  const { data, error } = await admin
    .from('clients')
    .insert({ operator_id: operatorId, name: 'Intake test client' })
    .select('id')
    .single()
  if (error) throw error
  clientId = data.id

  const { error: tokenError } = await admin.from('onboarding_tokens').insert([
    { token: expiredToken, client_id: clientId, expires_at: PAST },
    {
      token: usedToken,
      client_id: clientId,
      expires_at: FUTURE,
      used_at: new Date().toISOString(),
    },
    {
      token: usedAndExpiredToken,
      client_id: clientId,
      expires_at: PAST,
      used_at: new Date().toISOString(),
    },
  ])
  if (tokenError) throw tokenError
})

afterAll(async () => {
  // Every suite in this file is skipped without a live database, but a
  // file-level hook runs anyway. Nothing below works against a placeholder.
  if (!hasLiveSupabase()) return
  if (applicationId) await admin.from('applications').delete().eq('id', applicationId)
  // The tokens cascade from the client, but deleting them explicitly means a
  // failed cascade shows up here rather than as a mystery in the next run.
  await admin.from('onboarding_tokens').delete().eq('client_id', clientId)
  await admin.from('clients').delete().eq('id', clientId)
  if (operatorId) await admin.auth.admin.deleteUser(operatorId)
})

describe.skipIf(!hasLiveSupabase())('the public application endpoint', () => {
  it('saves the application even when scoring throws', async () => {
    const response = await POST(
      new Request('http://localhost/api/apply', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          full_name: 'Intake Test',
          email: applicantEmail,
          company: 'Intake Ltd',
          monthly_revenue_usd: 12000,
          answers: { goal: 'Inbound leads.' },
        }),
      })
    )

    // The applicant is told it worked, because for them it did - the row is
    // saved before the model is anywhere near it.
    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({ ok: true })

    expect(afterCallbacks).toHaveLength(1)
    await afterCallbacks[0]()

    const { data } = await admin
      .from('applications')
      .select('id, fit_score, scored_at, status')
      .eq('email', applicantEmail)
      .single()

    applicationId = data!.id

    // This is the decision: save first, score second. A provider outage costs
    // the operator a score, never an applicant.
    expect(data).not.toBeNull()
    expect(data!.fit_score).toBeNull()
    expect(data!.status).toBe('new')

    // And the failure is recorded, so the queue offers "Retry scoring" rather
    // than leaving the row on "Not scored yet" forever.
    expect(data!.scored_at).not.toBeNull()
  })
})

describe.skipIf(!hasLiveSupabase())('onboarding tokens', () => {
  it('refuses an expired token', async () => {
    const result = await checkToken(expiredToken)
    expect(result).toEqual({ ok: false, reason: 'expired' })
  })

  it('refuses a token that has already been used', async () => {
    const result = await checkToken(usedToken)
    expect(result).toEqual({ ok: false, reason: 'used' })
  })

  it('accepts a used token for uploads, but never an expired one', async () => {
    // The upload page deliberately reopens a spent link, so a client can send
    // a file they forgot without redoing the whole intake. The questionnaire
    // stays single-use. If allowUsed ever leaked into the questionnaire path,
    // the two assertions above would still pass - this is the one that fails.
    await expect(checkToken(usedToken, { allowUsed: true })).resolves.toEqual({
      ok: true,
      clientId,
    })

    // Expiry applies in both cases. Easy to lose, because allowUsed reads
    // like "skip the checks".
    await expect(checkToken(usedAndExpiredToken, { allowUsed: true })).resolves.toEqual({
      ok: false,
      reason: 'expired',
    })
  })

  it('refuses a token that was never issued', async () => {
    const result = await checkToken('no-such-token')
    expect(result).toEqual({ ok: false, reason: 'unknown' })
  })
})
