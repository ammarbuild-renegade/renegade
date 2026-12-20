import 'dotenv/config'
import { config } from 'dotenv'
import { createAdminClient } from '@/lib/supabase/admin'
import { processTranscript } from '@/lib/transcripts/process'

config({ path: '.env.local' })

/**
 * Re-run insight extraction on a transcript already in the database.
 *
 *   npx tsx scripts/reextract.ts "Morgan Reyes"
 *
 * `transcripts.content` holds the cleaned text precisely so a prompt change
 * can be re-run without re-reading the file, and this is the caller that
 * makes good on it. The interview screen's "Process again" button only
 * offers itself for a transcript that failed; after a prompt change the
 * transcripts worth re-running are the ones that succeeded.
 *
 * Replaces that transcript's items rather than adding to them - see the note
 * in processTranscript.
 */
async function main() {
  const name = process.argv[2]
  if (!name) throw new Error('Usage: npx tsx scripts/reextract.ts "<client name>"')

  const db = createAdminClient()

  const { data: client } = await db.from('clients').select('id, name').eq('name', name).single()
  if (!client) throw new Error(`No client named "${name}".`)

  const { data: transcripts } = await db
    .from('transcripts')
    .select('id, filename, content, item_count')
    .eq('client_id', client.id)
    .order('created_at', { ascending: false })

  if (!transcripts?.length) throw new Error(`${client.name} has no transcripts.`)

  for (const t of transcripts) {
    const { count: before } = await db
      .from('pov_items')
      .select('id', { count: 'exact', head: true })
      .eq('transcript_id', t.id)

    console.log(`\n  ${t.filename}`)
    console.log(`    before: ${before} items in the vault (item_count recorded ${t.item_count})`)

    await processTranscript(db, {
      transcriptId: t.id,
      clientId: client.id,
      clientSpeaker: client.name,
      content: t.content,
    })

    const { count: after } = await db
      .from('pov_items')
      .select('id', { count: 'exact', head: true })
      .eq('transcript_id', t.id)

    console.log(`    after:  ${after} items`)
  }
}

main().catch((e) => {
  console.error('  failed:', e.message)
  process.exit(1)
})
