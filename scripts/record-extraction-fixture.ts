import 'dotenv/config'
import { config } from 'dotenv'
import { readFileSync, writeFileSync } from 'node:fs'
import { extractInsights } from '@/lib/vault/extract'

config({ path: '.env.local' })

/**
 * Records one real model response to tests/fixtures/extraction-response.json.
 *
 * Section 4.3's filters are pure functions over a response and a transcript, so
 * they must be testable without a model call. That means one response has to be
 * recorded, committed and reused - this script is how it is produced, and
 * re-running it is how the fixture is refreshed after a prompt change.
 *
 *   npx tsx scripts/record-extraction-fixture.ts
 *
 * The fixture is NOT filtered. It is the model's raw claim, which is the point:
 * the filters are measured by how much of it they correctly throw away.
 */
async function main() {
  const transcript = readFileSync('tests/fixtures/interview-cleaned.txt', 'utf8')
    .split('\n')
    .filter((l) => !l.startsWith('#'))
    .join('\n')
    .trim()

  console.log(`transcript: ${transcript.split(/\s+/).filter(Boolean).length} words`)

  const result = await extractInsights(transcript)

  const byType = result.items.reduce<Record<string, number>>((acc, i) => {
    acc[i.type] = (acc[i.type] ?? 0) + 1
    return acc
  }, {})

  const bySpeaker = result.items.reduce<Record<string, number>>((acc, i) => {
    acc[i.speaker] = (acc[i.speaker] ?? 0) + 1
    return acc
  }, {})

  writeFileSync(
    'tests/fixtures/extraction-response.json',
    JSON.stringify(
      {
        _marker: 'ANONYMISED-FIXTURE',
        _note:
          'One real, UNFILTERED response from the insight-extraction prompt, run against ' +
          'tests/fixtures/interview-cleaned.txt. Regenerate with ' +
          'npx tsx scripts/record-extraction-fixture.ts after a prompt change.',
        _recorded: new Date().toISOString().slice(0, 10),
        _chunks: result.chunks,
        _duplicatesRemoved: result.duplicates,
        items: result.items,
      },
      null,
      2
    ) + '\n'
  )

  console.log(`\nrecorded ${result.items.length} items in ${result.chunks} chunk(s)`)
  console.log('by type   :', byType)
  console.log('by speaker:', bySpeaker)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
