import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { hasLiveSupabase } from './live'
import { createClient } from '@supabase/supabase-js'

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const PUBLISHABLE = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
const SECRET = process.env.SUPABASE_SECRET_KEY!

/** Admin client - bypasses every security rule. Test setup only. */
const admin = createClient(URL, SECRET, { auth: { persistSession: false } })

const PASSWORD = 'test-password-not-secret'
const emailA = `rls-a-${Date.now()}@example.com`
const emailB = `rls-b-${Date.now()}@example.com`

let userA = ''
let userB = ''
let clientOfA = ''

async function makeOperator(email: string) {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { role: 'operator', full_name: email },
  })
  if (error) throw error
  return data.user.id
}

/** A normal signed-in client, exactly like the app uses. */
async function signedInAs(email: string) {
  const c = createClient(URL, PUBLISHABLE, { auth: { persistSession: false } })
  const { error } = await c.auth.signInWithPassword({ email, password: PASSWORD })
  if (error) throw error
  return c
}

beforeAll(async () => {
  // Every suite in this file is skipped without a live database, but a
  // file-level hook runs anyway. Nothing below works against a placeholder.
  if (!hasLiveSupabase()) return
  userA = await makeOperator(emailA)
  userB = await makeOperator(emailB)

  const { data, error } = await admin
    .from('clients')
    .insert({ operator_id: userA, name: 'Operator A client', company: 'A Ltd' })
    .select('id')
    .single()
  if (error) throw error
  clientOfA = data.id
})

afterAll(async () => {
  // Every suite in this file is skipped without a live database, but a
  // file-level hook runs anyway. Nothing below works against a placeholder.
  if (!hasLiveSupabase()) return
  // The Brand Brain rows cascade from clients, so deleting the client is
  // enough. Done explicitly anyway, because a failed cascade would otherwise
  // leave rows behind that the next run's assertions would count.
  await admin.from('voice_cards').delete().eq('client_id', clientOfA)
  await admin.from('pillars').delete().eq('client_id', clientOfA)
  await admin.from('clients').delete().eq('id', clientOfA)
  await admin.auth.admin.deleteUser(userA)
  await admin.auth.admin.deleteUser(userB)
})

describe.skipIf(!hasLiveSupabase())('row-level security on clients', () => {
  it('lets an operator read their own client', async () => {
    const a = await signedInAs(emailA)
    const { data } = await a.from('clients').select('id').eq('id', clientOfA)

    // This test is not filler. Without it a policy that blocks EVERYTHING
    // would make the next two tests pass while the app is completely broken.
    expect(data).toHaveLength(1)
  })

  it('does not let another operator read it', async () => {
    const b = await signedInAs(emailB)
    const { data, error } = await b.from('clients').select('id').eq('id', clientOfA)

    // Postgres returns no rows rather than an error - the row is invisible,
    // not forbidden. Both of these assertions matter.
    expect(error).toBeNull()
    expect(data).toHaveLength(0)
  })

  it('does not let another operator write to it', async () => {
    const b = await signedInAs(emailB)
    await b.from('clients').update({ name: 'hijacked' }).eq('id', clientOfA)

    // The update reports no error - it simply matches no rows, because the row
    // is invisible to B. Proving it failed means reading the row back as admin.
    const { data: check } = await admin.from('clients').select('name').eq('id', clientOfA).single()
    expect(check?.name).toBe('Operator A client')
  })

  it('shows nothing at all to a signed-out visitor', async () => {
    const anon = createClient(URL, PUBLISHABLE, { auth: { persistSession: false } })
    const { data } = await anon.from('clients').select('id')
    expect(data).toHaveLength(0)
  })
})

/**
 * The Phase 3 tables.
 *
 * These carry the material the whole product is built on - how a client
 * writes, what they stand for, what they will say. The clients table being
 * isolated proves nothing about them: each has its own policies, and a policy
 * is easy to write so that it reads correctly and restricts nothing.
 *
 * voice_cards is tested because it is keyed on client_id alone, and pillars
 * because it has its own id and a client_id, which is the other shape in this
 * schema. A policy that works for both works for the rest.
 */
describe.skipIf(!hasLiveSupabase())('row-level security on the Brand Brain tables', () => {
  beforeAll(async () => {
    const { error: cardError } = await admin.from('voice_cards').insert({
      client_id: clientOfA,
      sketch: 'A sketch belonging to operator A.',
      banned_structures: ['No "Not X, but Y" construction in any form'],
      gold_set_ids: [],
    })
    if (cardError) throw cardError

    const { error: pillarError } = await admin.from('pillars').insert({
      client_id: clientOfA,
      name: 'A pillar of operator A',
      description: 'Belongs to operator A.',
      r3_objective: 'Revenue',
      evidence: 'A line operator A can quote.',
    })
    if (pillarError) throw pillarError
  })

  it('lets the owning operator read the voice card', async () => {
    const a = await signedInAs(emailA)
    const { data } = await a.from('voice_cards').select('sketch').eq('client_id', clientOfA)
    expect(data).toHaveLength(1)
  })

  it('hides the voice card from another operator', async () => {
    const b = await signedInAs(emailB)
    const { data, error } = await b.from('voice_cards').select('sketch').eq('client_id', clientOfA)
    expect(error).toBeNull()
    expect(data).toHaveLength(0)
  })

  it('does not let another operator rewrite the voice card', async () => {
    const b = await signedInAs(emailB)
    await b.from('voice_cards').update({ sketch: 'hijacked' }).eq('client_id', clientOfA)

    const { data } = await admin
      .from('voice_cards')
      .select('sketch')
      .eq('client_id', clientOfA)
      .single()
    expect(data?.sketch).toBe('A sketch belonging to operator A.')
  })

  it('does not let another operator insert a pillar into this client', async () => {
    const b = await signedInAs(emailB)

    // An insert is the one that returns an error rather than silently matching
    // no rows: there is no existing row to be invisible, so the WITH CHECK
    // clause has to reject it outright.
    const { error } = await b.from('pillars').insert({
      client_id: clientOfA,
      name: 'Planted by B',
      description: 'Should never exist.',
      r3_objective: 'Reach',
      evidence: 'None.',
    })
    expect(error).not.toBeNull()

    const { data } = await admin.from('pillars').select('name').eq('client_id', clientOfA)
    expect(data).toHaveLength(1)
  })

  it('hides pillars from a signed-out visitor', async () => {
    const anon = createClient(URL, PUBLISHABLE, { auth: { persistSession: false } })
    const { data } = await anon.from('pillars').select('id')
    expect(data).toHaveLength(0)
  })
})

/**
 * `source_documents` - the mandatory isolation test, extended from Phase 1.
 *
 * This is the table that actually holds a client's material: their
 * questionnaire answers, their own posts, the posts they admire, and from
 * Phase 4 their interview transcripts. The clients table being isolated
 * proves nothing about it, and a leak here is the one that matters - it is
 * another person's unpublished writing and what they said on a call.
 *
 * The storage_path case is tested separately from the row. A policy can hide
 * the row and still leave the file readable, because they are enforced by two
 * different sets of rules, and the file is the thing a leaked path would
 * fetch.
 */
describe.skipIf(!hasLiveSupabase())('row-level security on source_documents', () => {
  let documentId = ''

  beforeAll(async () => {
    const { data, error } = await admin
      .from('source_documents')
      .insert({
        client_id: clientOfA,
        type: 'past_post',
        content: 'A post operator A\u2019s client actually wrote.',
      })
      .select('id')
      .single()
    if (error) throw error
    documentId = data.id
  })

  afterAll(async () => {
    await admin.from('source_documents').delete().eq('client_id', clientOfA)
  })

  it('lets the owning operator read the document', async () => {
    const a = await signedInAs(emailA)
    const { data } = await a.from('source_documents').select('id').eq('id', documentId)

    // Same reason as the first test in this file: without it, a policy that
    // blocks everyone would make the rest of this block pass.
    expect(data).toHaveLength(1)
  })

  it('does not let another operator read it', async () => {
    const b = await signedInAs(emailB)
    const { data, error } = await b.from('source_documents').select('id, content')

    // Selected with no filter on purpose. Asking for the id you already know
    // tests a narrower thing than asking for everything you can see, and the
    // second is what a leak would look like.
    expect(error).toBeNull()
    expect(data).toHaveLength(0)
  })

  it('does not let another operator plant a document on this client', async () => {
    const b = await signedInAs(emailB)

    const { error } = await b.from('source_documents').insert({
      client_id: clientOfA,
      type: 'reference_post',
      content: 'Planted by B.',
    })

    // An insert has no existing row to be invisible, so WITH CHECK has to
    // reject it outright. Without this, B could write a reference post into
    // A's client and influence what that client's Voice Card learns from.
    expect(error).not.toBeNull()

    const { data } = await admin.from('source_documents').select('id').eq('client_id', clientOfA)
    expect(data).toHaveLength(1)
  })

  it('does not let another operator delete it', async () => {
    const b = await signedInAs(emailB)
    await b.from('source_documents').delete().eq('id', documentId)

    const { data } = await admin.from('source_documents').select('id').eq('id', documentId)
    expect(data).toHaveLength(1)
  })

  it('shows nothing to a signed-out visitor', async () => {
    const anon = createClient(URL, PUBLISHABLE, { auth: { persistSession: false } })
    const { data } = await anon.from('source_documents').select('id')
    expect(data).toHaveLength(0)
  })
})

/**
 * The file behind the row.
 *
 * `source_documents.storage_path` points into a private bucket, and bucket
 * policies are a separate set of rules from table policies. Hiding the row
 * and leaving the object readable is a real failure mode - it is what makes a
 * leaked path worth having - so it is asserted on its own.
 *
 * The uuid-regex guard in the policy is the reason for the last test here. A
 * malformed first path segment makes `::uuid` raise, and an error inside a
 * policy fails the whole query rather than hiding one row: one bad path and
 * every operator's listing breaks.
 */
describe.skipIf(!hasLiveSupabase())('storage isolation on client-files', () => {
  const path = () => `${clientOfA}/isolation-test.txt`
  const body = 'Operator A\u2019s client file.'

  beforeAll(async () => {
    const { error } = await admin.storage
      .from('client-files')
      .upload(path(), new Blob([body], { type: 'text/plain' }), { upsert: true })
    if (error) throw error
  })

  afterAll(async () => {
    await admin.storage.from('client-files').remove([path()])
  })

  it('lets the owning operator download the file', async () => {
    const a = await signedInAs(emailA)
    const { data, error } = await a.storage.from('client-files').download(path())

    expect(error).toBeNull()
    await expect(data!.text()).resolves.toBe(body)
  })

  it('does not let another operator download it', async () => {
    const b = await signedInAs(emailB)
    const { data, error } = await b.storage.from('client-files').download(path())

    // Storage refuses rather than returning nothing, so unlike a table read
    // this one is an error and not an empty result.
    expect(error).not.toBeNull()
    expect(data).toBeNull()
  })

  it('does not let another operator list the folder', async () => {
    const b = await signedInAs(emailB)
    const { data } = await b.storage.from('client-files').list(clientOfA)
    expect(data ?? []).toHaveLength(0)
  })

  it('does not let another operator overwrite the file', async () => {
    const b = await signedInAs(emailB)
    await b.storage
      .from('client-files')
      .upload(path(), new Blob(['replaced by B']), { upsert: true })

    const { data } = await admin.storage.from('client-files').download(path())
    await expect(data!.text()).resolves.toBe(body)
  })

  it('still lists cleanly when a path is not a client id', async () => {
    // Written with the service role, which bypasses the policy - that is the
    // only way such an object gets there, and the point is what it does to
    // everyone else's reads afterwards.
    const junk = 'not-a-uuid/planted.txt'
    await admin.storage.from('client-files').upload(junk, new Blob(['junk']), { upsert: true })

    const a = await signedInAs(emailA)
    const { data, error } = await a.storage.from('client-files').list(clientOfA)

    expect(error).toBeNull()
    expect(data).toHaveLength(1)

    await admin.storage.from('client-files').remove([junk])
  })
})
