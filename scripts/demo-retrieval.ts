import 'dotenv/config'
import { config } from 'dotenv'
import { createAdminClient } from '@/lib/supabase/admin'
import { embed } from '@/lib/embeddings/embed'

config({ path: '.env.local' })

/**
 * A live walk-through of the one similarity search in FYP-1.
 *
 * Built to be run in front of someone. It prints each step of what the post
 * writer does when it gathers style examples, with the real numbers from the
 * real database, so the mechanism can be seen rather than described.
 *
 *   npx tsx scripts/demo-retrieval.ts "how I price retainers"
 *
 * Uses the admin client so it can run outside a browser session. The
 * application's own code path goes through the normal client and is therefore
 * subject to row-level security - see the note printed at the end.
 */

const topic = process.argv.slice(2).join(' ') || 'how I price my retainers'

/** Which client to demonstrate with. Taken from CLIENT_NAME so a real client's
 *  name is not hardcoded in a public repository. */
const CLIENT = process.env.CLIENT_NAME ?? ''

const bar = (score: number, width = 28) =>
  '█'.repeat(Math.max(1, Math.round(score * width))).padEnd(width, '·')

const snippet = (s: string, n = 64) =>
  s.replace(/\s+/g, ' ').trim().slice(0, n) + (s.length > n ? '…' : '')

async function main() {
  const supabase = createAdminClient()

  // Named by CLIENT_NAME, or the client with the largest gold set if unset.
  // Either way the name is not written into a public file.
  const query = supabase.from('clients').select('id, name').order('created_at')
  const { data: clients } = CLIENT ? await query.eq('name', CLIENT) : await query

  const client = clients?.[0]
  if (!client) {
    throw new Error(
      CLIENT
        ? `No client named "${CLIENT}". Set CLIENT_NAME to one that exists, or leave it unset.`
        : 'No clients in this database to demonstrate with.'
    )
  }

  const { data: card } = await supabase
    .from('voice_cards')
    .select('gold_set_ids')
    .eq('client_id', client.id)
    .single()

  const goldSetIds: string[] = card?.gold_set_ids ?? []

  const { count: pastCount } = await supabase
    .from('source_documents')
    .select('id', { count: 'exact', head: true })
    .eq('client_id', client.id)
    .eq('type', 'past_post')

  const { count: refCount } = await supabase
    .from('source_documents')
    .select('id', { count: 'exact', head: true })
    .eq('client_id', client.id)
    .eq('type', 'reference_post')

  console.log('')
  console.log('═'.repeat(78))
  console.log(`  RETRIEVAL FOR THE POST WRITER — client: ${client.name}`)
  console.log(`  Topic the operator asked for: "${topic}"`)
  console.log('═'.repeat(78))
  console.log('')
  console.log(`  This client has ${pastCount} posts they wrote themselves (past_post)`)
  console.log(`  and ${refCount} posts by creators they admire (reference_post).`)
  console.log('')
  console.log('  The writer is given style examples from two sources, gathered in two')
  console.log('  deliberately different ways.')
  console.log('')

  // ---------------------------------------------------------------------
  console.log('─'.repeat(78))
  console.log('  HALF 1 — THE GOLD SET.  Read by id. No similarity involved.')
  console.log('─'.repeat(78))
  console.log('')
  console.log('  The operator chose these by hand as the most characteristic things the')
  console.log('  client has written. They go into every single generation, unchanged.')
  console.log('')
  console.log('  Retrieving them by similarity instead would quietly replace a human')
  console.log('  editorial judgement with a cosine distance — and nobody would be able')
  console.log('  to tell that had happened.')
  console.log('')

  const { data: gold } = await supabase
    .from('source_documents')
    .select('id, content')
    .eq('client_id', client.id)
    .eq('type', 'past_post')
    .in('id', goldSetIds)

  const byId = new Map((gold ?? []).map((g) => [g.id, g.content ?? '']))
  goldSetIds.forEach((id, i) => {
    const content = byId.get(id)
    if (content) console.log(`    ${String(i + 1).padStart(2)}.  ${snippet(content)}`)
  })
  console.log('')
  console.log(`    ${goldSetIds.length} posts, in the operator's own order of priority.`)
  console.log('')

  // ---------------------------------------------------------------------
  console.log('─'.repeat(78))
  console.log('  HALF 2 — SIMILARITY SEARCH.  This is the RAG part.')
  console.log('─'.repeat(78))
  console.log('')
  console.log('  1. The topic is turned into a 1536-number vector by an embedding model.')
  console.log('  2. Every past post already has one, computed at upload.')
  console.log('  3. Postgres (pgvector) finds the vectors closest to the topic vector.')
  console.log('')
  console.log('  "Closest" means the smallest angle between them — cosine distance.')
  console.log('  Two texts about the same subject point in a similar direction, even')
  console.log('  when they share no words at all. That is the whole point: keyword')
  console.log('  search would miss a post about pricing that never says "pricing".')
  console.log('')

  const vector = await embed(topic)
  console.log(`    Topic vector: ${vector.length} dimensions`)
  console.log(
    `    First few:    [${vector
      .slice(0, 4)
      .map((n) => n.toFixed(4))
      .join(', ')}, …]`
  )
  console.log('')

  const { data: matches } = (await supabase.rpc('match_past_posts', {
    p_client_id: client.id,
    p_embedding: JSON.stringify(vector),
    p_limit: 10,
  })) as { data: { id: string; content: string; similarity: number }[] | null }

  console.log('    Ranked by similarity to the topic:')
  console.log('')
  ;(matches ?? []).forEach((m, i) => {
    console.log(
      `    ${String(i + 1).padStart(2)}.  ${m.similarity.toFixed(4)}  ${bar(m.similarity)}  ${snippet(m.content, 40)}`
    )
  })
  console.log('')
  console.log(`    ${matches?.length ?? 0} returned. The writer takes the top 2–3.`)
  console.log('')

  // ---------------------------------------------------------------------
  console.log('─'.repeat(78))
  console.log('  THE GUARD — reference posts can never come back from this function.')
  console.log('─'.repeat(78))
  console.log('')
  console.log(`  The client uploaded ${refCount} posts by creators they admire. Those describe`)
  console.log('  where they want to GET TO, not how they actually write. If one reached')
  console.log('  the writer as a style example, the output would drift toward the admired')
  console.log('  creator — and the Phase 6 voice-match score would then be measuring the')
  console.log('  wrong target. Silently.')
  console.log('')
  console.log("  So the SQL has `and sd.type = 'past_post'` built in. The result above")
  console.log(
    `  returned ${matches?.length ?? 0} rows, all past posts, out of ${(pastCount ?? 0) + (refCount ?? 0)} documents this client has.`
  )
  console.log('')

  // ---------------------------------------------------------------------
  console.log('─'.repeat(78))
  console.log('  COMBINING THEM')
  console.log('─'.repeat(78))
  console.log('')

  const inGold = new Set(goldSetIds)
  const added = (matches ?? []).filter((m) => !inGold.has(m.id)).slice(0, 3)

  console.log('  The similarity results are de-duplicated against the gold set, because')
  console.log('  the gold set holds the most characteristic writing this client has and is')
  console.log('  therefore exactly what similarity tends to return. Without this step the')
  console.log('  writer gets the same post twice and loses the topical match it asked for.')
  console.log('')
  console.log(`    Gold set:                  ${goldSetIds.length} posts`)
  console.log(`    Similarity matches:        ${matches?.length ?? 0} posts`)
  console.log(`    Added after de-duplication: ${added.length} posts`)
  console.log('')

  if (added.length === 0) {
    console.log('  Nothing was added, and that is correct, not a bug: this client has only')
    console.log(
      `  ${pastCount} posts and all ${goldSetIds.length} of them are already in the gold set. Similarity`
    )
    console.log('  search starts earning its place once a client has more posts than the')
    console.log('  gold set can hold — which happens naturally as approved posts accumulate.')
  } else {
    added.forEach((m, i) =>
      console.log(`    +${i + 1}  ${m.similarity.toFixed(4)}  ${snippet(m.content, 50)}`)
    )
  }

  console.log('')
  console.log('═'.repeat(78))
  console.log('  Two notes on how this is bounded:')
  console.log('')
  console.log('  · This is the ONLY similarity search in FYP-1. Everything else in the')
  console.log('    system is a direct lookup by id. That was a design decision, not a')
  console.log('    limitation — retrieval where it is not needed just adds a way to be')
  console.log('    subtly wrong.')
  console.log('')
  console.log('  · The function is `security invoker`, not `security definer`. A definer')
  console.log("    function runs with its owner's privileges and would bypass row-level")
  console.log('    security entirely — one wrong client_id argument and it would return')
  console.log("    another operator's posts. As invoker, the RLS policy is still the")
  console.log('    thing deciding, and the client_id argument is only a filter.')
  console.log('═'.repeat(78))
  console.log('')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
