import 'dotenv/config'
import { config } from 'dotenv'
import { createAdminClient } from '@/lib/supabase/admin'
import { proposeIdeas } from '@/lib/posts/ideas'

config({ path: '.env.local' })

/**
 * What the idea proposer returns, printed so it can be judged.
 *
 *   CLIENT_NAME="..." npx tsx scripts/demo-post-ideas.ts [count]
 *
 * Admin client, for the same reason as demo-write-post.ts: the screen that
 * will call this is not built, and `cookies` throws outside a request.
 */
const CLIENT = process.env.CLIENT_NAME

async function main() {
  const db = createAdminClient()
  const query = db.from('clients').select('id, name').order('created_at')
  const { data: clients } = CLIENT ? await query.eq('name', CLIENT) : await query
  const client = clients?.[0]
  if (!client) throw new Error('No client found. Set CLIENT_NAME.')

  const count = Number(process.argv[2]) || undefined
  console.log(`\n  Client: ${client.name}\n`)

  const ideas = await proposeIdeas({ clientId: client.id, count, db })

  console.log(`  ${ideas.length} ideas\n`)
  ideas.forEach((idea, i) => {
    console.log(`  ${i + 1}. [${idea.r3Objective}] ${idea.pillarName}`)
    console.log(`     ${idea.angle}`)
    console.log(`     why: ${idea.rationale}`)
    console.log(`     from ${idea.povIds.length} vault item(s)\n`)
  })
}

main().catch((e) => {
  console.error('  failed:', e.message)
  process.exit(1)
})
