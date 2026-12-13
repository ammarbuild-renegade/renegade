'use client'

import { use, useRef, useState } from 'react'
import Link from 'next/link'
import {
  FileText,
  Upload,
  RefreshCw,
  ArrowUpRight,
  FileCheck2,
  Clock3,
  AlertCircle,
  X,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'

type TranscriptStatus = 'processed' | 'unprocessed' | 'uploading'

type Transcript = {
  id: string
  name: string
  uploadedAt: string
  status: TranscriptStatus
  itemCount?: number
}

export default function InterviewPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = use(params)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [transcripts, setTranscripts] = useState<Transcript[]>([])
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [error, setError] = useState('')

  const acceptedTypes = ['.txt', '.vtt', '.docx']

  const handleFileChange = (file?: File) => {
    if (!file) return

    const extension = file.name.substring(file.name.lastIndexOf('.')).toLowerCase()

    if (!acceptedTypes.includes(extension)) {
      setError('Unsupported file format. Please upload a .txt, .vtt, or .docx file.')
      setSelectedFile(null)
      return
    }

    setError('')
    setSelectedFile(file)
  }

  const handleUploadPreview = () => {
    if (!selectedFile) return

    const newTranscript: Transcript = {
      id: crypto.randomUUID(),
      name: selectedFile.name,
      uploadedAt: 'Just now',
      status: 'uploading',
    }

    setTranscripts((current) => [newTranscript, ...current])
    setSelectedFile(null)

    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const handleRemoveTranscript = (id: string) => {
    setTranscripts((current) => current.filter((item) => item.id !== id))
  }

  return (
    <div className="space-y-8 pb-10">
      {/* Page heading */}
      <div className="space-y-2">
        <p className="text-muted-foreground text-sm">
          <Link href={`/c/${clientId}`} className="hover:text-foreground transition">
            Client workspace
          </Link>
          {' / '}
          Interview
        </p>

        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">
            Interview transcripts
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Upload founder interviews and manage the knowledge extraction process.
          </p>
        </div>
      </div>

      {/* Upload section */}
      <Card>
        <CardHeader>
          <CardTitle>Upload a transcript</CardTitle>
          <CardDescription>Add a transcript from a completed founder interview.</CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="border-border bg-muted/30 hover:border-primary/50 hover:bg-muted/60 flex w-full flex-col items-center justify-center rounded-lg border border-dashed px-6 py-10 text-center transition"
          >
            <div className="border-border bg-background mb-3 rounded-lg border p-3">
              <Upload className="text-muted-foreground size-5" />
            </div>

            <span className="text-sm font-medium">Choose a transcript file</span>

            <span className="text-muted-foreground mt-1 text-xs">
              Browse your device to select a file
            </span>

            <span className="text-muted-foreground mt-3 text-xs">
              Supported formats: .VTT, .TXT, .DOCX
            </span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".vtt,.txt,.docx,text/plain"
            className="hidden"
            onChange={(event) => handleFileChange(event.target.files?.[0])}
          />

          {error && (
            <div className="border-destructive/30 bg-destructive/5 text-destructive flex items-start gap-2 rounded-lg border p-3 text-sm">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              {error}
            </div>
          )}

          {selectedFile && (
            <div className="border-border flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-3">
                <FileText className="text-muted-foreground size-5 shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-medium break-all">{selectedFile.name}</p>
                  <p className="text-muted-foreground text-xs">
                    {(selectedFile.size / 1024).toFixed(1)} KB · Selected locally
                  </p>
                </div>
              </div>

              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedFile(null)}
                >
                  Cancel
                </Button>
                <Button type="button" size="sm" onClick={handleUploadPreview}>
                  Add to list
                </Button>
              </div>
            </div>
          )}

          <p className="text-muted-foreground text-xs leading-5">
            Renegade does not record calls or transcribe audio. Upload an existing interview
            transcript to begin the knowledge extraction workflow.
          </p>
        </CardContent>
      </Card>

      {/* Transcript list */}
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Transcript library</CardTitle>
              <CardDescription>
                Uploaded interview transcripts and their processing status.
              </CardDescription>
            </div>

            <span className="text-muted-foreground text-xs">
              {transcripts.length} {transcripts.length === 1 ? 'transcript' : 'transcripts'}
            </span>
          </div>
        </CardHeader>

        <CardContent>
          {transcripts.length === 0 ? (
            <div className="border-border flex flex-col items-center justify-center rounded-lg border border-dashed px-6 py-12 text-center">
              <div className="border-border bg-muted/40 mb-4 rounded-xl border p-3">
                <FileText className="text-muted-foreground size-6" />
              </div>

              <h3 className="text-sm font-semibold">No transcripts yet</h3>

              <p className="text-muted-foreground mt-2 max-w-md text-sm leading-6">
                Upload a founder interview transcript in VTT, TXT, or DOCX format. Renegade will use
                the transcript to identify the founder&apos;s experiences, insights, and
                perspectives.
              </p>

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-5"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload />
                Upload transcript
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {transcripts.map((transcript) => (
                <div
                  key={transcript.id}
                  className="border-border flex flex-col gap-4 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="border-border bg-muted/40 rounded-lg border p-2">
                      <FileText className="text-muted-foreground size-5" />
                    </div>

                    <div className="min-w-0">
                      <p className="text-sm font-medium break-all">{transcript.name}</p>
                      <p className="text-muted-foreground mt-1 text-xs">
                        Uploaded {transcript.uploadedAt}
                      </p>

                      {transcript.status === 'processed' && (
                        <p className="text-muted-foreground mt-2 text-xs">
                          {transcript.itemCount ?? 0} knowledge items extracted
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                    {transcript.status === 'processed' && (
                      <>
                        <span className="bg-muted inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium">
                          <FileCheck2 className="size-3.5" />
                          Processed
                        </span>

                        <Link
                          href={`/c/${clientId}/knowledge-vault`}
                          className="text-foreground inline-flex items-center gap-1 text-sm font-medium hover:underline"
                        >
                          Knowledge Vault
                          <ArrowUpRight className="size-3.5" />
                        </Link>
                      </>
                    )}

                    {transcript.status === 'unprocessed' && (
                      <>
                        <span className="bg-muted text-muted-foreground inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium">
                          <Clock3 className="size-3.5" />
                          Not processed
                        </span>

                        <Button type="button" variant="outline" size="sm">
                          <RefreshCw />
                          Process again
                        </Button>
                      </>
                    )}

                    {transcript.status === 'uploading' && (
                      <div className="flex w-full flex-col gap-2 sm:w-40">
                        <Skeleton className="h-4 w-24" />
                        <Skeleton className="h-3 w-full" />
                      </div>
                    )}

                    {transcript.status === 'uploading' && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Remove local preview"
                        onClick={() => handleRemoveTranscript(transcript.id)}
                      >
                        <X />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Integration note */}
      <div className="border-border bg-muted/30 rounded-lg border p-4">
        <p className="text-muted-foreground text-sm leading-6">
          <span className="text-foreground font-medium">Integration note:</span> This screen
          currently demonstrates the frontend workflow. Persistent uploads, transcript processing,
          and extracted item counts will be connected to the backend transcript pipeline.
        </p>
      </div>
    </div>
  )
}
