import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'
import { hasLiveSupabase } from './live'

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co'
const PUBLISHABLE = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || 'placeholder'
const SECRET = process.env.SUPABASE_SECRET_KEY || 'placeholder'
const PASSWORD = 'test-password-not-secret'

const admin = createClient<Database>(URL, SECRET, { auth: { persistSession: false } })
const suffix = Date.now()
const operatorAEmail = `phase4-rls-a-${suffix}@example.com`
const operatorBEmail = `phase4-rls-b-${suffix}@example.com`
const clientEmail = `phase4-rls-client-${suffix}@example.com`

let operatorAId = ''
let operatorBId = ''
let clientUserId = ''
let clientAId = ''
let clientBId = ''
let transcriptId = ''
let draftPostId = ''
let reviewPostId = ''
let postDraftId = ''
let povId = ''
let operatorA: SupabaseClient<Database>
let operatorB: SupabaseClient<Database>
let clientUser: SupabaseClient<Database>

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

async function signedInAs(email: string) {
  const client = createClient<Database>(URL, PUBLISHABLE, { auth: { persistSession: false } })
  const { error } = await client.auth.signInWithPassword({ email, password: PASSWORD })
  if (error) throw error
  return client
}

type RowsResult = { data: unknown[] | null; error: unknown }
type TableChecks = {
  name: string
  readOwn: () => Promise<RowsResult>
  readAsB: () => Promise<RowsResult>
  insertAsB: () => Promise<unknown>
  updateAsB: () => Promise<RowsResult>
  deleteAsB: () => Promise<RowsResult>
  readAsAdmin: () => Promise<RowsResult>
}

beforeAll(async () => {
  if (!hasLiveSupabase()) return

  operatorAId = await makeOperator(operatorAEmail)
  operatorBId = await makeOperator(operatorBEmail)

  const { data: clientA, error: clientAError } = await admin
    .from('clients')
    .insert({ operator_id: operatorAId, name: 'Phase 4 RLS client A', company: 'Test Company A' })
    .select('id')
    .single()
  if (clientAError) throw clientAError
  clientAId = clientA.id

  const { data: clientB, error: clientBError } = await admin
    .from('clients')
    .insert({ operator_id: operatorBId, name: 'Phase 4 RLS client B', company: 'Test Company B' })
    .select('id')
    .single()
  if (clientBError) throw clientBError
  clientBId = clientB.id

  const { data: clientAuth, error: clientAuthError } = await admin.auth.admin.createUser({
    email: clientEmail,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { role: 'client_user', full_name: clientEmail },
  })
  if (clientAuthError) throw clientAuthError
  clientUserId = clientAuth.user.id

  const { error: membershipError } = await admin
    .from('client_users')
    .insert({ id: clientUserId, client_id: clientAId, email: clientEmail })
  if (membershipError) throw membershipError

  const { data: transcript, error: transcriptError } = await admin
    .from('transcripts')
    .insert({
      client_id: clientAId,
      storage_path: `${clientAId}/phase4-rls.vtt`,
      filename: 'phase4-rls.vtt',
      source_format: 'vtt',
      content: 'Client: A sentence for the Phase 4 isolation test.',
    })
    .select('id')
    .single()
  if (transcriptError) throw transcriptError
  transcriptId = transcript.id

  const { data: draftPost, error: draftPostError } = await admin
    .from('posts')
    .insert({ client_id: clientAId, content: 'Private draft content.', status: 'draft' })
    .select('id')
    .single()
  if (draftPostError) throw draftPostError
  draftPostId = draftPost.id

  const { data: reviewPost, error: reviewPostError } = await admin
    .from('posts')
    .insert({
      client_id: clientAId,
      content: 'Post available for client review.',
      status: 'review',
    })
    .select('id')
    .single()
  if (reviewPostError) throw reviewPostError
  reviewPostId = reviewPost.id

  const { data: postDraft, error: postDraftError } = await admin
    .from('post_drafts')
    .insert({
      client_id: clientAId,
      post_id: draftPostId,
      provider: 'openai',
      model: 'rls-test-model',
      content: 'An unpublished model draft.',
    })
    .select('id')
    .single()
  if (postDraftError) throw postDraftError
  postDraftId = postDraft.id

  const { data: pov, error: povError } = await admin
    .from('pov_items')
    .insert({
      client_id: clientAId,
      content: 'A vault item used for RLS testing.',
      category: 'opinion',
      quote: 'A sentence for the Phase 4 isolation test.',
      transcript_id: transcriptId,
    })
    .select('id')
    .single()
  if (povError) throw povError
  povId = pov.id

  const { error: sourceError } = await admin
    .from('post_sources')
    .insert({ client_id: clientAId, post_id: reviewPostId, pov_id: povId })
  if (sourceError) throw sourceError

  operatorA = await signedInAs(operatorAEmail)
  operatorB = await signedInAs(operatorBEmail)
  clientUser = await signedInAs(clientEmail)
}, 60000)

afterAll(async () => {
  if (!hasLiveSupabase()) return

  if (clientAId) await admin.from('clients').delete().eq('id', clientAId)
  if (clientBId) await admin.from('clients').delete().eq('id', clientBId)
  if (clientUserId) await admin.auth.admin.deleteUser(clientUserId)
  if (operatorAId) await admin.auth.admin.deleteUser(operatorAId)
  if (operatorBId) await admin.auth.admin.deleteUser(operatorBId)
}, 60000)

const tableChecks: TableChecks[] = [
  {
    name: 'transcripts',
    readOwn: async () => operatorA.from('transcripts').select('id').eq('id', transcriptId),
    readAsB: async () => operatorB.from('transcripts').select('id'),
    insertAsB: async () =>
      (
        await operatorB.from('transcripts').insert({
          client_id: clientAId,
          storage_path: `${clientAId}/planted.vtt`,
          filename: 'planted.vtt',
          source_format: 'vtt',
          content: 'Planted by operator B.',
        })
      ).error,
    updateAsB: async () =>
      operatorB
        .from('transcripts')
        .update({ content: 'Changed by operator B.' })
        .eq('id', transcriptId)
        .select('id'),
    deleteAsB: async () =>
      operatorB.from('transcripts').delete().eq('id', transcriptId).select('id'),
    readAsAdmin: async () => admin.from('transcripts').select('id').eq('client_id', clientAId),
  },
  {
    name: 'posts',
    readOwn: async () => operatorA.from('posts').select('id').eq('id', draftPostId),
    readAsB: async () => operatorB.from('posts').select('id'),
    insertAsB: async () =>
      (
        await operatorB
          .from('posts')
          .insert({ client_id: clientAId, content: 'Planted by operator B.' })
      ).error,
    updateAsB: async () =>
      operatorB
        .from('posts')
        .update({ content: 'Changed by operator B.' })
        .eq('id', draftPostId)
        .select('id'),
    deleteAsB: async () => operatorB.from('posts').delete().eq('id', draftPostId).select('id'),
    readAsAdmin: async () => admin.from('posts').select('id').eq('client_id', clientAId),
  },
  {
    name: 'post_drafts',
    readOwn: async () => operatorA.from('post_drafts').select('id').eq('id', postDraftId),
    readAsB: async () => operatorB.from('post_drafts').select('id'),
    insertAsB: async () =>
      (
        await operatorB.from('post_drafts').insert({
          client_id: clientAId,
          post_id: reviewPostId,
          provider: 'openai',
          model: 'rls-test-model',
          content: 'Planted by operator B.',
        })
      ).error,
    updateAsB: async () =>
      operatorB
        .from('post_drafts')
        .update({ content: 'Changed by operator B.' })
        .eq('id', postDraftId)
        .select('id'),
    deleteAsB: async () =>
      operatorB.from('post_drafts').delete().eq('id', postDraftId).select('id'),
    readAsAdmin: async () => admin.from('post_drafts').select('id').eq('client_id', clientAId),
  },
  {
    name: 'post_sources',
    readOwn: async () =>
      operatorA
        .from('post_sources')
        .select('post_id,pov_id')
        .eq('post_id', reviewPostId)
        .eq('pov_id', povId),
    readAsB: async () => operatorB.from('post_sources').select('post_id,pov_id'),
    insertAsB: async () =>
      (
        await operatorB.from('post_sources').insert({
          client_id: clientAId,
          post_id: draftPostId,
          pov_id: povId,
        })
      ).error,
    updateAsB: async () =>
      operatorB
        .from('post_sources')
        .update({ client_id: clientBId })
        .eq('post_id', reviewPostId)
        .eq('pov_id', povId)
        .select('post_id,pov_id'),
    deleteAsB: async () =>
      operatorB
        .from('post_sources')
        .delete()
        .eq('post_id', reviewPostId)
        .eq('pov_id', povId)
        .select('post_id,pov_id'),
    readAsAdmin: async () =>
      admin.from('post_sources').select('post_id,pov_id').eq('client_id', clientAId),
  },
]

describe.skipIf(!hasLiveSupabase())('Phase 4 table isolation between operators', () => {
  for (const table of tableChecks) {
    it(`lets the owning operator read ${table.name}`, async () => {
      const { data, error } = await table.readOwn()
      expect(error).toBeNull()
      expect(data).toHaveLength(1)
    })

    it(`hides ${table.name} from another operator`, async () => {
      const { data, error } = await table.readAsB()
      expect(error).toBeNull()
      expect(data).toHaveLength(0)
    })

    // Each of the three below reads the owning client's rows before and after
    // operator B acts, and asserts the count did not move. Counting rather than
    // fetching the one known id is what catches a row planted under a fresh id.
    // Comparing against a baseline rather than a literal is what keeps it
    // correct as fixtures change - client A already holds two posts, because
    // the client-visibility suite needs one draft and one in review.

    it(`prevents another operator from inserting into ${table.name}`, async () => {
      const { data: rowsBefore } = await table.readAsAdmin()
      expect(await table.insertAsB()).not.toBeNull()
      const { data: rowsAfter } = await table.readAsAdmin()
      expect(rowsAfter).toHaveLength(rowsBefore?.length ?? 0)
    })

    it(`prevents another operator from updating ${table.name}`, async () => {
      const { data: rowsBefore } = await table.readAsAdmin()
      const { data, error } = await table.updateAsB()
      expect(error).toBeNull()
      expect(data).toHaveLength(0)
      const { data: rowsAfter } = await table.readAsAdmin()
      expect(rowsAfter).toHaveLength(rowsBefore?.length ?? 0)
    })

    it(`prevents another operator from deleting from ${table.name}`, async () => {
      const { data: rowsBefore } = await table.readAsAdmin()
      const { data, error } = await table.deleteAsB()
      expect(error).toBeNull()
      expect(data).toHaveLength(0)
      const { data: rowsAfter } = await table.readAsAdmin()
      expect(rowsAfter).toHaveLength(rowsBefore?.length ?? 0)
    })
  }
})

describe.skipIf(!hasLiveSupabase())('Phase 4 post visibility for client users', () => {
  it('shows a review post to its client user', async () => {
    const { data, error } = await clientUser.from('posts').select('id').eq('id', reviewPostId)
    expect(error).toBeNull()
    expect(data).toHaveLength(1)
  })

  it('hides a draft post from its client user', async () => {
    const { data, error } = await clientUser.from('posts').select('id').eq('id', draftPostId)
    expect(error).toBeNull()
    expect(data).toHaveLength(0)
  })
})
