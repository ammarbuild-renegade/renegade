import 'dotenv/config'
import { config } from 'dotenv'
import { createAdminClient } from '@/lib/supabase/admin'
import { embedSourceDocument } from '@/lib/embeddings/embed'

config({ path: '.env.local' })

/**
 * Backfills embeddings for past posts that do not have one.
 *
 * Phase 2 embeds on upload, but posts that arrived before that route existed -
 * or that were retyped from reference_post to past_post afterwards - have a
 * null vector and are therefore invisible to match_past_posts. Nothing read
 * those vectors until the Phase 4 post writer, so the gap only becomes
 * visible now.
 *
 *   npx tsx scripts/embed-past-posts.ts
 */
async function main() {
  const supabase = createAdminClient()

  const { data: docs, error } = await supabase
    .from('source_documents')
    .select('id, client_id, content')
    .eq('type', 'past_post')
    .is('embedding', null)

  if (error) throw error

  const withText = (docs ?? []).filter((d) => d.content?.trim())
  console.log(
    `${withText.length} past posts need embedding (${docs?.length ?? 0} without a vector).`
  )

  let done = 0
  for (const doc of withText) {
    try {
      await embedSourceDocument(doc.id)
      done++
      process.stdout.write(`\r  embedded ${done}/${withText.length}`)
    } catch (e) {
      console.error(`\n  failed on ${doc.id}:`, e instanceof Error ? e.message : e)
    }
  }

  console.log(`\nDone. ${done} embedded.`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
