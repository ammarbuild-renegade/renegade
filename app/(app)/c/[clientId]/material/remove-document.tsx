'use client'

import { useState, useTransition } from 'react'
import { AlertCircle, Trash2 } from 'lucide-react'
import { deleteDocument } from './actions'

/**
 * Removing a document, with one confirmation step.
 *
 * Deliberately not a browser confirm() dialog: those are blocked in some
 * embedded browsers and cannot say what is about to happen. Two clicks, and
 * the second one names the consequence.
 */
export function RemoveDocument({ documentId, what }: { documentId: string; what: string }) {
  const [pending, startTransition] = useTransition()
  const [armed, setArmed] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (error) {
    return (
      <span className="text-destructive inline-flex items-center gap-1.5 text-xs">
        <AlertCircle size={13} strokeWidth={1.75} />
        {error}
      </span>
    )
  }

  if (!armed) {
    return (
      <button
        type="button"
        onClick={() => setArmed(true)}
        className="text-muted-foreground/60 hover:text-destructive hover:bg-muted inline-flex items-center gap-1.5 rounded p-1 text-xs transition-colors"
        aria-label={`Remove ${what}`}
      >
        <Trash2 size={14} strokeWidth={1.75} />
      </button>
    )
  }

  return (
    <span className="flex items-center gap-2 text-xs">
      <span className="text-muted-foreground">Remove {what}?</span>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const r = await deleteDocument(documentId)
            if (r.error) setError(r.error)
          })
        }
        className="text-destructive font-medium"
      >
        {pending ? 'Removing…' : 'Yes, remove'}
      </button>
      <button
        type="button"
        onClick={() => setArmed(false)}
        className="text-muted-foreground hover:text-foreground"
      >
        Cancel
      </button>
    </span>
  )
}
