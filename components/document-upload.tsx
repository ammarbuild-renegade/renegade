'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AlertCircle, CheckCircle2, FileWarning, Loader2, UploadCloud } from 'lucide-react'

export type UploadArea = {
  type: 'past_post' | 'reference_post' | 'brand_kit'
  label: string
  body: string
  accept: string
}

type Status = { done: number; failed: { name: string; error: string }[]; noText: string[] }

/**
 * Uploading files into one client's material.
 *
 * Used by the operator on a client's screens and by the client on their own
 * add-documents link. Only the endpoint differs, so both pass one in.
 *
 * Files go one request at a time rather than as a batch. Vercel caps a request
 * body at 4.5 MB, so a batch of four ordinary documents can exceed it while
 * every file in it is fine - and one request means one bad file reports itself
 * by name instead of failing the whole upload.
 */
export function DocumentUpload({
  endpoint,
  areas,
  refreshAfter = false,
}: {
  endpoint: string
  areas: UploadArea[]
  /** Re-render the server component afterwards, so a new row shows up. */
  refreshAfter?: boolean
}) {
  const router = useRouter()
  const [busy, setBusy] = useState<string | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const [status, setStatus] = useState<Record<string, Status>>({})
  const inputs = useRef<Record<string, HTMLInputElement | null>>({})

  async function upload(type: UploadArea['type'], files: FileList | null) {
    if (!files || files.length === 0) return

    setBusy(type)
    const result: Status = { done: 0, failed: [], noText: [] }

    for (const file of Array.from(files)) {
      const form = new FormData()
      form.append('file', file)
      form.append('type', type)

      try {
        const response = await fetch(endpoint, { method: 'POST', body: form })
        const payload = await response.json().catch(() => ({}))

        if (!response.ok) {
          result.failed.push({ name: file.name, error: payload.error ?? 'Upload failed.' })
          continue
        }

        result.done += 1

        // Stored, but nothing could be read out of it. Worth saying now: the
        // file counts as uploaded everywhere else and teaches nothing.
        if (payload.hasText === false) result.noText.push(file.name)
      } catch {
        result.failed.push({ name: file.name, error: 'Could not reach the server.' })
      }
    }

    setStatus((s) => ({ ...s, [type]: result }))
    setBusy(null)

    // Let the same files be picked again after a failure.
    const input = inputs.current[type]
    if (input) input.value = ''

    if (refreshAfter && result.done > 0) router.refresh()
  }

  return (
    <div className="flex flex-col gap-5">
      {areas.map((area) => {
        const s = status[area.type]

        const active = over === area.type

        return (
          <div key={area.type}>
            <p className="text-sm font-medium">{area.label}</p>
            <p className="text-muted-foreground mt-0.5 mb-2 text-sm">{area.body}</p>

            {/*
              A label around a hidden input, so the whole block is the control
              rather than the browser's "Choose Files / No file chosen" pair,
              which reads as an unstyled form field next to everything else on
              the page.

              It takes a drop as well as a click. An operator who has a .docx
              in a folder drags it; making it look like a drop target without
              accepting a drop would be the kind of detail that gets noticed
              in a demo.
            */}
            <label
              onDragOver={(e) => {
                e.preventDefault()
                if (busy === null) setOver(area.type)
              }}
              onDragLeave={() => setOver(null)}
              onDrop={(e) => {
                e.preventDefault()
                setOver(null)
                if (busy === null) upload(area.type, e.dataTransfer.files)
              }}
              className={
                busy !== null
                  ? 'border-border text-muted-foreground flex cursor-not-allowed items-center justify-center gap-2.5 rounded-lg border border-dashed px-4 py-5 text-sm opacity-60'
                  : active
                    ? 'border-brand bg-brand-soft text-brand flex cursor-pointer items-center justify-center gap-2.5 rounded-lg border border-dashed px-4 py-5 text-sm'
                    : 'border-border text-muted-foreground hover:border-brand-line hover:bg-muted/50 flex cursor-pointer items-center justify-center gap-2.5 rounded-lg border border-dashed px-4 py-5 text-sm transition-colors'
              }
            >
              {busy === area.type ? (
                <Loader2 size={17} strokeWidth={1.75} className="animate-spin" />
              ) : (
                <UploadCloud size={17} strokeWidth={1.75} />
              )}
              {busy === area.type ? 'Uploading…' : 'Drop files here, or click to choose'}

              <input
                ref={(el) => {
                  inputs.current[area.type] = el
                }}
                type="file"
                multiple
                accept={area.accept}
                disabled={busy !== null}
                onChange={(event) => upload(area.type, event.target.files)}
                className="sr-only"
              />
            </label>

            {s && busy !== area.type && (
              <div className="mt-2 flex flex-col gap-1.5 text-sm">
                {s.done > 0 && (
                  <p className="text-muted-foreground flex items-start gap-2">
                    <CheckCircle2 size={15} strokeWidth={1.75} className="mt-0.5 shrink-0" />
                    {s.done} file{s.done === 1 ? '' : 's'} added.
                  </p>
                )}

                {s.noText.map((name) => (
                  <p key={name} className="text-muted-foreground flex items-start gap-2">
                    <FileWarning size={15} strokeWidth={1.75} className="mt-0.5 shrink-0" />
                    <span>
                      <span className="font-mono text-xs">{name}</span> was stored but no text could
                      be read from it, so nothing can be written from it yet.
                    </span>
                  </p>
                ))}

                {s.failed.map((f) => (
                  <p key={f.name} className="text-destructive flex items-start gap-2">
                    <AlertCircle size={15} strokeWidth={1.75} className="mt-0.5 shrink-0" />
                    <span>
                      <span className="font-mono text-xs">{f.name}</span> — {f.error}
                    </span>
                  </p>
                ))}
              </div>
            )}
          </div>
        )
      })}

      {areas.length > 1 && (
        <p className="text-muted-foreground text-xs">
          .txt, .md, .docx and .pdf, up to 4 MB each. Several files at once is fine.
        </p>
      )}
    </div>
  )
}
