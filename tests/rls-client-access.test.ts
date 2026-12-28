import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'
import { hasLiveSupabase } from './live'

/**
 * What a signed-in client can reach. CLAUDE.md rule 9.
 *
 * "A client sees only their own workspace, and only posts that have reached
 * review or later." The portal screens show nothing else, but a screen is not
 * access control: the publishable key ships to the browser by design, so
 * whatever RLS grants a client user, that client can read straight from the
 * API with the session they were given.
 *
 * Migration 0005 granted select on five tables of the operator's working
 * materials. Migration 0010 took them back. This asserts they stay taken back,
 * because the next person to add a client-facing screen will be tempted to add
 * a policy rather than pass the data down from a server component.
 */

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co'
const PUBLISHABLE = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || 'placeholder'
const SECRET = process.env.SUPABASE_SECRET_KEY || 'placeholder'
const PASSWORD = 'test-password-not-secret'

const admin = createClient<Database>(URL, SECRET, { auth: { persistSession: false } })
const suffix = Date.now()

let operatorId = ''
let clientUserId = ''
let clientId = ''
let client: SupabaseClient<Database>

/** Tables holding the operator's working materials. A client sees none. */
const FORBIDDEN = [
  ['pov_items', 'content'],
  ['pillars', 'name'],
  ['voice_cards', 'sketch'],
  ['blueprints', 'client_id'],
  ['source_documents', 'type'],
  ['transcripts', 'filename'],
] as const

describe.runIf(hasLiveSupabase())('A client session reads posts and nothing else', () => {
  beforeAll(async () => {
    const op = await admin.auth.admin.createUser({
      email: `portal-op-${suffix}@example.com`,
      password: PASSWORD,
      email_confirm: true,
      user_metadata: { role: 'operator' },
    })
    if (op.error) throw op.error
    operatorId = op.data.user.id

    const { data: c, error: ce } = await admin
      .from('clients')
      .insert({ name: `Portal Client ${suffix}`, operator_id: operatorId, status: 'active' })
      .select('id')
      .single()
    if (ce) throw ce
    clientId = c.id

    const cu = await admin.auth.admin.createUser({
      email: `portal-client-${suffix}@example.com`,
      password: PASSWORD,
      email_confirm: true,
      user_metadata: { role: 'client_user' },
    })
    if (cu.error) throw cu.error
    clientUserId = cu.data.user.id

    await admin.from('client_users').insert({
      id: clientUserId,
      client_id: clientId,
      email: `portal-client-${suffix}@example.com`,
    })

    // One of each, so "sees posts" and "sees only review onward" are separable.
    await admin.from('posts').insert([
      { client_id: clientId, content: 'A draft nobody should see.', status: 'draft' },
      { client_id: clientId, content: 'In QA, still not theirs.', status: 'qa' },
      { client_id: clientId, content: 'Sent for review.', status: 'review' },
    ])

    // Material the forbidden tables can actually return, so an empty result
    // proves the policy rather than an empty table.
    const { error: pillarError } = await admin.from('pillars').insert({
      client_id: clientId,
      name: 'A pillar',
      r3_objective: 'Reach',
      description: 'Only the operator may read this.',
      evidence: 'Said so in the interview.',
      sort_order: 1,
    })
    if (pillarError) throw pillarError

    client = createClient<Database>(URL, PUBLISHABLE, { auth: { persistSession: false } })
    const { error } = await client.auth.signInWithPassword({
      email: `portal-client-${suffix}@example.com`,
      password: PASSWORD,
    })
    if (error) throw error
  }, 60_000)

  afterAll(async () => {
    if (clientId) await admin.from('clients').delete().eq('id', clientId)
    if (clientUserId) await admin.auth.admin.deleteUser(clientUserId)
    if (operatorId) await admin.auth.admin.deleteUser(operatorId)
  }, 60_000)

  it('resolves its own client, which is how a client screen knows who it is', async () => {
    const { data } = await client
      .from('client_users')
      .select('client_id')
      .eq('id', clientUserId)
      .maybeSingle()
    expect(data?.client_id).toBe(clientId)
  })

  it('reads its own client, for the name on screen', async () => {
    const { data } = await client.from('clients').select('name').eq('id', clientId)
    expect(data?.length).toBe(1)
  })

  it('sees the review post', async () => {
    const { data } = await client.from('posts').select('status').eq('client_id', clientId)
    expect(data?.map((p) => p.status)).toContain('review')
  })

  it('never sees draft or qa, by policy rather than by query', async () => {
    const { data } = await client.from('posts').select('status').eq('client_id', clientId)
    const statuses = data?.map((p) => p.status) ?? []
    expect(statuses).not.toContain('draft')
    expect(statuses).not.toContain('qa')
  })

  it.each(FORBIDDEN)(
    'cannot read %s — the operator\u2019s working material',
    async (table, column) => {
      const { data } = await client.from(table).select(column).limit(5)
      expect(data ?? []).toHaveLength(0)
    }
  )

  it('proves the pillar it cannot read does exist', async () => {
    const { data } = await admin.from('pillars').select('id').eq('client_id', clientId)
    expect(data?.length).toBe(1)
  })
})
