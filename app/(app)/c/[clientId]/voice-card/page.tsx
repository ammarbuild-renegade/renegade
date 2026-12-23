import { createClient } from '@/lib/supabase/server'
import { voiceCardReadiness } from '@/lib/brand/voice-card'
import { PageHeader } from '@/components/page-header'
import { VoiceCardEditor } from './editor'

export default async function VoiceCardPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params
  const supabase = await createClient()

  const [{ data: card }, { data: posts }, { count: questionnaires }, { count: interviews }] =
    await Promise.all([
      supabase
        .from('voice_cards')
        .select('sketch, banned_structures, gold_set_ids, generated_at, edited_at')
        .eq('client_id', clientId)
        .maybeSingle(),
      supabase
        .from('source_documents')
        .select('id, content')
        .eq('client_id', clientId)
        .eq('type', 'past_post')
        .order('created_at'),
      supabase
        .from('source_documents')
        .select('id', { count: 'exact', head: true })
        .eq('client_id', clientId)
        .eq('type', 'questionnaire'),
      supabase
        .from('transcripts')
        .select('id', { count: 'exact', head: true })
        .eq('client_id', clientId)
        .not('processed_at', 'is', null),
    ])

  // Only posts with text. One without any teaches nothing and would waste a
  // slot in a gold set that holds five to eight.
  const pastPosts = (posts ?? [])
    .filter((p) => p.content?.trim())
    .map((p) => ({ id: p.id, content: p.content as string }))

  // The card is generated automatically once the material is there. When it
  // is not, the screen names the document that is missing rather than offering
  // a button that would produce a card built on nothing.
  const readiness = voiceCardReadiness({
    hasQuestionnaire: (questionnaires ?? 0) > 0,
    pastPostCount: pastPosts.length,
    hasProcessedTranscript: (interviews ?? 0) > 0,
  })

  // A gold set id that is no longer one of this client's past posts.
  //
  // generateVoiceCard filters the model's ids when the card is made, but that
  // only holds at that moment. Retype a document afterwards - from past_post
  // to reference_post, which is the correction you make when posts turn out
  // not to be the client's own - and a valid gold set becomes an invalid one
  // with nothing anywhere saying so. The ids are dropped from what the editor
  // shows and the operator is told how many, rather than the screen quietly
  // disagreeing with the database.
  const ownIds = new Set(pastPosts.map((p) => p.id))
  const savedGoldSet: string[] = card?.gold_set_ids ?? []
  const goldSetIds = savedGoldSet.filter((id) => ownIds.has(id))
  const strayGoldSetIds = savedGoldSet.length - goldSetIds.length

  return (
    <div className="max-w-3xl">
      <PageHeader
        eyebrow="Brand brain"
        title="Voice Card"
        description="How this client writes. Every post the system drafts is held against it, so it is worth correcting until it reads true."
      />

      {/*
        Keyed on generated_at so a generate or regenerate remounts the editor.
        The editor seeds its fields from these props with useState, which runs
        only on mount - without the key, generating a card leaves every field
        at the empty value it mounted with while the database holds the real
        one. Saving does not change generated_at, so an operator's unsaved
        corrections survive a save.
      */}
      <VoiceCardEditor
        key={card?.generated_at ?? 'empty'}
        missing={readiness.missing}
        clientId={clientId}
        card={
          card
            ? {
                sketch: card.sketch,
                banned_structures: (card.banned_structures as string[]) ?? [],
                gold_set_ids: goldSetIds,
                generated_at: card.generated_at,
                edited_at: card.edited_at,
              }
            : null
        }
        pastPosts={pastPosts}
        coldStart={pastPosts.length < 5}
        strayGoldSetIds={strayGoldSetIds}
      />
    </div>
  )
}
