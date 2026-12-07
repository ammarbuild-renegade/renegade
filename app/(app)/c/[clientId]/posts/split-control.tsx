'use client'

import { useState, useTransition } from 'react'
import { splitDocument } from './actions'
import type { SplitCandidate } from '@/lib/posts/split'
import { Button } from '@/components/ui/button'

/**
 * Lets the operator choose how a multi-post document is cut up.
 *
 * Every strategy that found something is offered with its count, rather than
 * one auto-detected answer. Seeing that headings give 33 and blank lines give
 * 1 is what makes the choice obvious - and gives the operator something to
 * disagree with when the heuristic is wrong.
 */
export function SplitControl({
  documentId,
  candidates,
}: {
  documentId: string
  candidates: SplitCandidate[]
}) {
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [chosen, setChosen] = useState(candidates[0]?.strategy)

  if (candidates.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        This document could not be separated into posts automatically. The operator can split it by
        hand, or ask the client to send the posts individually.
      </p>
    )
  }

  const preview = candidates.find((c) => c.strategy === chosen)

  function run() {
    setError(null)
    startTransition(async () => {
      const r = await splitDocument(documentId, chosen!)
      if ('error' in r && r.error) setError(r.error)
    })
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        {candidates.map((c) => (
          <label key={c.strategy} className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              name="strategy"
              value={c.strategy}
              checked={chosen === c.strategy}
              onChange={() => setChosen(c.strategy)}
            />
            <span className="font-medium">
              {c.posts.length} post{c.posts.length === 1 ? '' : 's'}
            </span>
            <span className="text-muted-foreground">{c.label}</span>
          </label>
        ))}
      </div>

      {preview && preview.posts[0] && (
        <div className="border-border bg-muted/30 rounded border p-3">
          <p className="text-muted-foreground mb-1 font-mono text-[10px] tracking-[0.12em] uppercase">
            First post would be
          </p>
          <p className="line-clamp-4 text-sm whitespace-pre-wrap">
            {preview.posts[0].slice(0, 300)}
          </p>
        </div>
      )}

      {error && <p className="text-destructive text-sm">{error}</p>}

      <div>
        <Button type="button" size="sm" onClick={run} disabled={pending || !chosen}>
          {pending ? 'Splitting…' : `Split into ${preview?.posts.length ?? 0} posts`}
        </Button>
      </div>
    </div>
  )
}
