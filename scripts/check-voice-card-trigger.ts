/**
 * Does the automatic Voice Card fire when it should, and stay quiet otherwise?
 *
 * Reports what generateVoiceCardIfReady would do for every client without
 * generating anything: a client with a card returns before it spends, and a
 * client missing material returns before it spends. Only a client that is
 * ready and has no card would call the model, and this says so rather than
 * doing it.
 */
import { config } from 'dotenv'
config({ path: '.env.local' })

import { createAdminClient } from '../lib/supabase/admin'
import { voiceCardReadiness } from '../lib/brand/voice-card-readiness'

async function main() {
  const db = createAdminClient()
  const { data: clients } = await db.from('clients').select('id, name').order('name')

  for (const c of clients ?? []) {
    const [{ data: card }, { count: posts }, { count: interviews }, { count: questionnaires }] =
      await Promise.all([
        db.from('voice_cards').select('client_id').eq('client_id', c.id).maybeSingle(),
        db
          .from('source_documents')
          .select('id', { count: 'exact', head: true })
          .eq('client_id', c.id)
          .eq('type', 'past_post'),
        db
          .from('transcripts')
          .select('id', { count: 'exact', head: true })
          .eq('client_id', c.id)
          .not('processed_at', 'is', null),
        db
          .from('source_documents')
          .select('id', { count: 'exact', head: true })
          .eq('client_id', c.id)
          .eq('type', 'questionnaire'),
      ])

    const r = voiceCardReadiness({
      hasQuestionnaire: (questionnaires ?? 0) > 0,
      pastPostCount: posts ?? 0,
      hasProcessedTranscript: (interviews ?? 0) > 0,
    })

    const verdict = card
      ? 'skips - card already exists'
      : r.ready
        ? 'WOULD GENERATE'
        : `waits - needs ${r.missing.join(' + ')}`

    console.log(`${c.name.padEnd(22)} ${verdict}`)
  }
}

main()
