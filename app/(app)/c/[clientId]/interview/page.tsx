import { createClient } from '@/lib/supabase/server'
import { defaultSpeakerFor, speakerLabelsIn } from '@/lib/transcripts/speakers'
import { ErrorPanel } from '@/components/error-panel'
import { PageHeader } from '@/components/page-header'
import { Interview, type TranscriptRow } from './interview'

export default async function InterviewPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params
  const supabase = await createClient()

  const [{ data: client }, { data: transcripts, error }] = await Promise.all([
    supabase.from('clients').select('name').eq('id', clientId).maybeSingle(),
    supabase
      .from('transcripts')
      .select('id, filename, source_format, processed_at, item_count, created_at, content')
      .eq('client_id', clientId)
      .order('created_at', { ascending: false }),
  ])

  // Speaker labels are derived here so the full transcript text never
  // travels to the browser - the screen needs the names for its picker,
  // not forty minutes of conversation.
  const rows: TranscriptRow[] = (transcripts ?? []).map((t) => ({
    id: t.id,
    filename: t.filename,
    sourceFormat: t.source_format,
    processedAt: t.processed_at,
    itemCount: t.item_count,
    createdAt: t.created_at,
    speakerLabels: speakerLabelsIn(t.content),
    defaultSpeaker: defaultSpeakerFor(speakerLabelsIn(t.content), client?.name),
  }))

  return (
    <div className="max-w-3xl">
      <PageHeader
        eyebrow="Brand brain"
        title="Interview"
        description="Upload the transcript after each interview. The client's own points land in the Knowledge Vault, ready to write from."
      />

      {error ? (
        <ErrorPanel title="Transcripts could not be loaded">
          {error.message} - refresh the page, and if it keeps happening the database is the place to
          look.
        </ErrorPanel>
      ) : (
        <Interview
          clientId={clientId}
          clientName={client?.name ?? 'the client'}
          transcripts={rows}
        />
      )}
    </div>
  )
}
