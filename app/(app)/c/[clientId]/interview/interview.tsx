'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { FileAudio, Upload } from 'lucide-react'
import { processTranscriptAgain } from './actions'
import { EmptyState } from '@/components/empty-state'
import { ErrorPanel } from '@/components/error-panel'
import { SectionCard } from '@/components/section-card'
import { StatusPill } from '@/components/status-pill'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'

export type TranscriptRow = {
  id: string
  filename: string
  sourceFormat: string
  processedAt: string | null
  itemCount: number | null
  createdAt: string
  speakerLabels: string[]
  /** The label that means this client, resolved on the server, or null when
   *  none of them does. Null leaves the picker unselected on purpose - see
   *  defaultSpeakerFor in lib/transcripts/speakers.ts. */
  defaultSpeaker: string | null
}

/**
 * The interview screen: upload a transcript, watch it become vault items.
 *
 * Three row states, kept visually distinct because they mean different
 * things. Processed shows the item count and a way into the vault. Not
 * processed means extraction failed or has not finished, and offers
 * Process again with a speaker picker - the row does not store which
 * label the first attempt used, so the operator says who the client is.
 * A transcript uploaded a moment ago shows as a skeleton while the upload
 * is in flight, not a spinner: the shape of the row that is coming.
 */
export function Interview({
  clientId,
  clientName,
  transcripts,
}: {
  clientId: string
  clientName: string
  transcripts: TranscriptRow[]
}) {
  const router = useRouter()
  const fileInput = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [speakerChoice, setSpeakerChoice] = useState<{
    labels: string[]
    selected: string
  } | null>(null)
  const [processingId, setProcessingId] = useState<string | null>(null)
  const [rowError, setRowError] = useState<{ id: string; message: string } | null>(null)
  const [, startTransition] = useTransition()

  const hasUnprocessed = transcripts.some((t) => !t.processedAt)

  // Extraction runs after the upload response, so an unprocessed row may
  // simply still be working. Refresh quietly until none are left.
  useEffect(() => {
    if (!hasUnprocessed) return
    const timer = setInterval(() => router.refresh(), 6000)
    return () => clearInterval(timer)
  }, [hasUnprocessed, router])

  async function upload(clientSpeaker?: string) {
    if (!file || uploading) return
    setUploading(true)
    setUploadError(null)

    const body = new FormData()
    body.append('file', file)
    if (clientSpeaker) body.append('clientSpeaker', clientSpeaker)

    try {
      const res = await fetch(`/api/clients/${clientId}/transcripts`, {
        method: 'POST',
        body,
      })
      const data = await res.json().catch(() => ({}))

      if (!res.ok) {
        if (Array.isArray(data.speakerLabels) && data.speakerLabels.length > 0) {
          // The client's name is not a label in this file. Nothing was
          // saved; the operator picks who the client is and resubmits.
          // Unselected, not first-in-file. The first speaker is the
          // operator, and a wrong pre-selection invites the operator not to
          // read the names.
          setSpeakerChoice({
            labels: data.speakerLabels,
            selected: '',
          })
          setUploadError(data.error ?? 'Which speaker is the client?')
        } else {
          setSpeakerChoice(null)
          setUploadError(data.error ?? 'The upload failed. Try again.')
        }
        return
      }

      setFile(null)
      setSpeakerChoice(null)
      if (fileInput.current) fileInput.current.value = ''
      router.refresh()
    } catch {
      setUploadError('The upload failed. Check your connection and try again.')
    } finally {
      setUploading(false)
    }
  }

  function processAgain(transcript: TranscriptRow, clientSpeaker: string) {
    setProcessingId(transcript.id)
    setRowError(null)
    startTransition(async () => {
      const result = await processTranscriptAgain(clientId, transcript.id, clientSpeaker)
      setProcessingId(null)
      if (result.error) {
        setRowError({ id: transcript.id, message: result.error })
      } else {
        router.refresh()
      }
    })
  }

  return (
    <div className="space-y-6">
      <SectionCard
        title="Upload a transcript"
        description="The recording tool's export of your interview with the client. Renegade reads it and pulls the client's own points into the Knowledge Vault."
      >
        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={fileInput}
            type="file"
            accept=".vtt,.txt,.docx"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null)
              setSpeakerChoice(null)
              setUploadError(null)
            }}
            className="file:border-border file:bg-muted text-sm file:mr-3 file:rounded-lg file:border file:px-3 file:py-1.5 file:text-sm"
          />
          <Button onClick={() => upload()} disabled={!file || uploading}>
            <Upload size={16} strokeWidth={1.75} />
            {uploading ? 'Uploading…' : 'Upload'}
          </Button>
          <p className="text-muted-foreground text-sm">.vtt, .txt or .docx, up to 4 MB</p>
        </div>

        {speakerChoice && (
          <div className="border-border bg-muted mt-4 rounded-xl border p-4">
            <p className="text-sm">
              Which speaker is {clientName}? The name on the client record is not a label in this
              file, so nothing was saved yet.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <select
                value={speakerChoice.selected}
                onChange={(e) => setSpeakerChoice({ ...speakerChoice, selected: e.target.value })}
                className="border-border bg-background rounded-lg border px-2 py-1.5 text-sm"
              >
                {/* A real option for the empty state. Without it the
                    browser shows the first label while the value is '',
                    so the screen would claim a choice nobody made. */}
                <option value="">Choose a speaker…</option>
                {speakerChoice.labels.map((label) => (
                  <option key={label} value={label}>
                    {label}
                  </option>
                ))}
              </select>
              <Button
                onClick={() => upload(speakerChoice.selected)}
                disabled={uploading || !speakerChoice.selected}
              >
                Upload as this speaker
              </Button>
            </div>
          </div>
        )}

        {uploadError && !speakerChoice && (
          <div className="mt-4">
            <ErrorPanel title="That transcript was not uploaded">{uploadError}</ErrorPanel>
          </div>
        )}
      </SectionCard>

      {transcripts.length === 0 && !uploading ? (
        <EmptyState icon={FileAudio} title="No transcripts yet">
          After an interview, upload the transcript here. Renegade never records the call itself -
          it reads the file your recording tool exported (.vtt, .txt or .docx) and turns the
          client&apos;s own words into Knowledge Vault items, each with the quote it came from.
        </EmptyState>
      ) : (
        <SectionCard title="Transcripts">
          <ul className="divide-border divide-y">
            {uploading && (
              <li className="py-4" aria-hidden>
                <Skeleton className="h-4 w-56" />
                <Skeleton className="mt-2 h-3 w-36" />
              </li>
            )}
            {transcripts.map((transcript) => (
              <TranscriptItem
                key={transcript.id}
                clientId={clientId}
                clientName={clientName}
                transcript={transcript}
                processing={processingId === transcript.id}
                error={rowError?.id === transcript.id ? rowError.message : null}
                onProcessAgain={(speaker) => processAgain(transcript, speaker)}
              />
            ))}
          </ul>
        </SectionCard>
      )}
    </div>
  )
}

function TranscriptItem({
  clientId,
  clientName,
  transcript,
  processing,
  error,
  onProcessAgain,
}: {
  clientId: string
  clientName: string
  transcript: TranscriptRow
  processing: boolean
  error: string | null
  onProcessAgain: (clientSpeaker: string) => void
}) {
  // Empty when the server could not match the client to a label. The
  // previous default was whoever spoke first, which in an interview is the
  // operator - so the common case pre-selected the wrong person and the run
  // failed on the first attempt.
  const [speaker, setSpeaker] = useState(transcript.defaultSpeaker ?? '')

  const uploaded = new Date(transcript.createdAt).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })

  return (
    <li className="py-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="min-w-0 flex-1 truncate text-sm font-medium">{transcript.filename}</p>
        {transcript.processedAt ? (
          <StatusPill status="Processed" tone="done" />
        ) : (
          <StatusPill status="Not processed" tone="warn" />
        )}
      </div>
      <p className="text-muted-foreground mt-1 text-sm">
        {transcript.sourceFormat.toUpperCase()} · uploaded {uploaded}
        {transcript.processedAt &&
          ` · ${transcript.itemCount ?? 0} vault item${transcript.itemCount === 1 ? '' : 's'}`}
      </p>

      {transcript.processedAt ? (
        <p className="mt-2 text-sm">
          <Link
            href={`/c/${clientId}/vault`}
            className="text-brand underline-offset-4 hover:underline"
          >
            See them in the Knowledge Vault
          </Link>
        </p>
      ) : (
        <div className="mt-3">
          <p className="text-muted-foreground text-sm">
            Extraction has not finished, or it failed. If this stays here, pick which speaker is{' '}
            {clientName} and process it again.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <select
              value={speaker}
              onChange={(e) => setSpeaker(e.target.value)}
              className="border-border bg-background rounded-lg border px-2 py-1.5 text-sm"
              aria-label="Which speaker is the client"
            >
              <option value="">Choose a speaker…</option>
              {transcript.speakerLabels.map((label) => (
                <option key={label} value={label}>
                  {label}
                </option>
              ))}
            </select>
            <Button
              variant="outline"
              onClick={() => onProcessAgain(speaker)}
              disabled={processing || !speaker}
            >
              {processing ? 'Processing…' : 'Process again'}
            </Button>
          </div>
          {error && (
            <div className="mt-3">
              <ErrorPanel title="Processing failed">{error}</ErrorPanel>
            </div>
          )}
        </div>
      )}
    </li>
  )
}
