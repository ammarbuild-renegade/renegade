import 'dotenv/config'
import { config } from 'dotenv'
import { createAdminClient } from '@/lib/supabase/admin'
import { writePost, chooseDraft, countWords } from '@/lib/posts/write'

config({ path: '.env.local' })

/**
 * A live walk-through of the post writer. Sections 6 and 7 of the Phase 4
 * guide, and steps 4 to 8 of the end-to-end check in section 9.
 *
 * Built to be run in front of someone, like demo-retrieval.ts. It writes a
 * real post from real vault items and prints what went into it, so the claim
 * the product rests on - that every post is traceable to something the client
 * actually said - can be checked rather than asserted.
 *
 *   npx tsx scripts/demo-write-post.ts
 *   npx tsx scripts/demo-write-post.ts --pillar <id> --items <id>,<id>
 *   npx tsx scripts/demo-write-post.ts --choose      (pick a draft at the end)
 *
 * With no arguments it takes the newest pillar and the three newest vault
 * items for the chosen client, which is enough to demonstrate the mechanism.
 *
 * Uses the admin client so it can run outside a browser session, which is the
 * whole reason this exists: the screen that will call writePost is section
 * 8.2 and is not built, so until it is there is no other way to reach the
 * writer or to run those steps of the end-to-end check. The application's own
 * path goes through the normal client and is subject to row-level security -
 * see the note printed at the end.
 */

/** Which client to demonstrate with. Taken from CLIENT_NAME so a real
 *  client's name is not hardcoded in a public repository. */
const CLIENT = process.env.CLIENT_NAME ?? ''

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`)
  return i === -1 ? undefined : process.argv[i + 1]
}
const wantsChoose = process.argv.includes('--choose')

const snippet = (s: string, n = 72) =>
  s.replace(/\s+/g, ' ').trim().slice(0, n) + (s.trim().length > n ? '…' : '')

const rule = (label = '') =>
  console.log(`\n${label ? `── ${label} ` : ''}${'─'.repeat(Math.max(4, 72 - label.length))}`)

async function main() {
  const supabase = createAdminClient()

  const query = supabase.from('clients').select('id, name').order('created_at')
  const { data: clients } = CLIENT ? await query.eq('name', CLIENT) : await query
  const client = clients?.[0]

  if (!client) {
    console.error(
      CLIENT
        ? `No client named "${CLIENT}". Set CLIENT_NAME to one that exists, or unset it.`
        : 'No clients in the database. Create one first.'
    )
    process.exit(1)
  }

  console.log(`\nClient: ${client.name}`)

  // ---- What the post will be built from ----------------------------------

  const pillarId = arg('pillar')
  const { data: pillars } = await supabase
    .from('pillars')
    .select('id, name, description, r3_objective')
    .eq('client_id', client.id)
    .order('created_at', { ascending: false })

  const pillar = pillarId ? pillars?.find((p) => p.id === pillarId) : pillars?.[0]

  if (!pillar) {
    console.error(
      pillarId
        ? `No pillar ${pillarId} for this client.`
        : 'This client has no pillars yet. Generate them on the pillars screen first.'
    )
    process.exit(1)
  }

  const itemIds = arg('items')
    ?.split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const { data: allItems } = await supabase
    .from('pov_items')
    .select('id, content, quote, category')
    .eq('client_id', client.id)
    .order('created_at', { ascending: false })

  const items = itemIds
    ? (allItems ?? []).filter((i) => itemIds.includes(i.id))
    : (allItems ?? []).slice(0, 3)

  if (items.length === 0) {
    console.error(
      'This client has no vault items. Upload a transcript first — a post is written\n' +
        'from the vault, and rule 5 means nothing is saved without one.'
    )
    process.exit(1)
  }

  rule('Input')
  console.log(`Pillar      ${pillar.name}  [${pillar.r3_objective}]`)
  console.log(`            ${snippet(pillar.description ?? '', 68)}`)
  console.log(`\nVault items (${items.length} of ${allItems?.length ?? 0} available)`)
  for (const i of items) {
    console.log(`  · [${i.category}] ${snippet(i.content)}`)
    console.log(`      quote: "${snippet(i.quote ?? '', 62)}"`)
  }

  // ---- Write -------------------------------------------------------------

  rule('Writing')
  console.log('Both providers run on the same input, in parallel.\n')

  const started = Date.now()
  const result = await writePost({
    clientId: client.id,
    pillarId: pillar.id,
    povIds: items.map((i) => i.id),
    db: supabase,
  })
  const seconds = ((Date.now() - started) / 1000).toFixed(1)

  console.log(`post ${result.postId}   ${seconds}s`)

  if (result.coldStart) {
    console.log(
      '\nCOLD START: this client has fewer than five of their own posts, so the\n' +
        'style signal came from reference posts. This is voice *direction*, not\n' +
        'voice *matching*, and the voice-match score is not yet meaningful.'
    )
  }

  for (const f of result.failed) {
    console.log(`  ${f.provider} produced nothing: ${f.reason}`)
  }

  // ---- The drafts --------------------------------------------------------

  const { data: drafts } = await supabase
    .from('post_drafts')
    .select('id, provider, model, content, chosen')
    .eq('post_id', result.postId)
    .order('provider')

  rule('Drafts')
  console.log(
    'Unlabelled on the screen, on purpose: the operator should pick the better\n' +
      'post, not the model they expect to be better. Labelled here because this\n' +
      'is the demo, and which one is kept is a measured result for the report.\n'
  )

  for (const d of drafts ?? []) {
    const words = countWords(d.content)
    const band = words >= 80 && words <= 350 ? 'within 80–350' : `OUTSIDE 80–350 (${words})`
    console.log(`  ${d.provider} / ${d.model}   ${words} words, ${band}`)
    console.log(`    ${snippet(d.content, 68)}\n`)
  }

  // ---- Traceability: the claim the product rests on ----------------------

  const { data: sources } = await supabase
    .from('post_sources')
    .select('pov_id, pov_items ( content, quote )')
    .eq('post_id', result.postId)

  rule('Traceability')
  console.log(
    'post_sources is written from what went into the prompt, never from what the\n' +
      'model says it used — it does not know, and will answer anyway.\n'
  )
  console.log(`  ${sources?.length ?? 0} rows, against ${items.length} items sent:`)

  for (const s of sources ?? []) {
    const pov = s.pov_items as unknown as { content: string; quote: string | null } | null
    console.log(`  · ${snippet(pov?.content ?? '(missing)', 60)}`)
    console.log(`      "${snippet(pov?.quote ?? '', 60)}"`)
  }

  const traceable = (sources?.length ?? 0) === items.length
  console.log(`\n  ${traceable ? 'Every item sent is recorded.' : 'MISMATCH — check section 6.'}`)

  // ---- Optionally record a choice ----------------------------------------

  if (wantsChoose && drafts?.length) {
    rule('Choosing')
    const pick = drafts[0]
    await chooseDraft(result.postId, pick.id, supabase)
    const { data: after } = await supabase
      .from('post_drafts')
      .select('provider, chosen')
      .eq('post_id', result.postId)
      .order('provider')
    console.log(`Chose the ${pick.provider} draft.`)
    for (const d of after ?? []) console.log(`  ${d.provider}: chosen = ${d.chosen}`)
    console.log('\nThe draft that was not chosen stays. It is the measurement.')
  }

  rule()
  console.log(
    'This ran as the service role, so no policy was applied. The screen that will\n' +
      'call writePost uses the operator client, where RLS restricts every table to\n' +
      'clients that operator owns. Isolation is proved in tests/rls-phase4.test.ts,\n' +
      'not by this script.\n'
  )
}

main().catch((e) => {
  console.error(`\n${e instanceof Error ? e.message : e}\n`)
  process.exit(1)
})
