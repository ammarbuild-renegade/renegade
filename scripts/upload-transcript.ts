import 'dotenv/config'
import { config } from 'dotenv'
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { createAdminClient } from '@/lib/supabase/admin'
import { parseVtt } from '@/lib/transcripts/parse'
import { speakerLabelsIn, defaultSpeakerFor } from '@/lib/transcripts/speakers'
import { processTranscript } from '@/lib/transcripts/process'

config({ path: '.env.local' })

/**
 * Upload a .vtt for a client and extract it, outside the browser.
 *
 *   CLIENT_NAME="..." npx tsx scripts/upload-transcript.ts <path>
 *
 * The same sequence as the upload route - store the file, insert the row with
 * the cleaned text, then extract - so a transcript added this way is
 * indistinguishable from one added through the screen. Admin client, because
 * `cookies` throws outside a request.
 */
async function main() {
  const path = process.argv[2]
  if (!path)
    throw new Error('Usage: CLIENT_NAME="..." npx tsx scripts/upload-transcript.ts <file.vtt>')

  const db = createAdminClient()
  const { data: client } = await db
    .from('clients')
    .select('id, name')
    .eq('name', process.env.CLIENT_NAME ?? '')
    .single()
  if (!client) throw new Error('No such client. Set CLIENT_NAME.')

  const filename = basename(path)
  const content = parseVtt(readFileSync(path, 'utf8'))

  const labels = speakerLabelsIn(content)
  const speaker = defaultSpeakerFor(labels, client.name)
  if (!speaker) {
    throw new Error(`None of the speaker labels ${JSON.stringify(labels)} match "${client.name}".`)
  }

  const storagePath = `${client.id}/${crypto.randomUUID()}-${filename.replace(/[^\w.\-]+/g, '-')}`
  const { error: uploadError } = await db.storage
    .from('client-files')
    .upload(storagePath, readFileSync(path), { contentType: 'text/vtt' })
  if (uploadError) throw new Error(`Upload failed: ${uploadError.message}`)

  const { data: row, error: rowError } = await db
    .from('transcripts')
    .insert({
      client_id: client.id,
      storage_path: storagePath,
      filename,
      source_format: 'vtt',
      content,
    })
    .select('id')
    .single()

  if (rowError || !row) {
    await db.storage.from('client-files').remove([storagePath])
    throw new Error(`Could not record the transcript: ${rowError?.message}`)
  }

  console.log(`\n  ${filename}`)
  console.log(`    ${content.trim().split(/\s+/).length} words`)
  console.log(`    speakers: ${labels.join(', ')}`)
  console.log(`    client speaker: ${speaker}`)

  await processTranscript(db, {
    transcriptId: row.id,
    clientId: client.id,
    clientSpeaker: speaker,
    content,
  })

  const { count } = await db
    .from('pov_items')
    .select('id', { count: 'exact', head: true })
    .eq('transcript_id', row.id)

  console.log(`    extracted: ${count} vault items`)
}

main().catch((e) => {
  console.error('  failed:', e.message)
  process.exit(1)
})
