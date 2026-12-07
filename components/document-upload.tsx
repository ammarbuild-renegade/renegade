'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'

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

        return (
          <div key={area.type}>
            <p className="text-sm font-medium">{area.label}</p>
            <p className="text-muted-foreground mt-0.5 mb-2 text-sm">{area.body}</p>

            <input
              ref={(el) => {
                inputs.current[area.type] = el
              }}
              type="file"
              multiple
              accept={area.accept}
              disabled={busy !== null}
              onChange={(event) => upload(area.type, event.target.files)}
              className="file:border-border file:bg-background hover:file:bg-muted/60 block w-full cursor-pointer text-sm file:mr-3 file:cursor-pointer file:rounded-md file:border file:px-3 file:py-1.5 file:text-sm"
            />

            {busy === area.type && <p className="text-muted-foreground mt-2 text-sm">Uploading…</p>}

            {s && busy !== area.type && (
              <div className="mt-2 flex flex-col gap-1 text-sm">
                {s.done > 0 && (
                  <p className="text-muted-foreground">
                    {s.done} file{s.done === 1 ? '' : 's'} added.
                  </p>
                )}

                {s.noText.map((name) => (
                  <p key={name} className="text-muted-foreground">
                    <span className="font-mono text-[12px]">{name}</span> was stored but no text
                    could be read from it, so nothing can be written from it yet.
                  </p>
                ))}

                {s.failed.map((f) => (
                  <p key={f.name} className="text-destructive">
                    <span className="font-mono text-[12px]">{f.name}</span> — {f.error}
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
