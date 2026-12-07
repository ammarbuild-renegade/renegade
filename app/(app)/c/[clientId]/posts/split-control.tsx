'use client'

import { useState, useTransition } from 'react'
import { splitDocument } from './actions'
import type { SplitCandidate } from '@/lib/posts/split'
import { Button } from '@/components/ui/button'

/**
 * Cutting one uploaded document into one row per post.
 *
 * Leads with the best guess and a single button, because that guess is right
 * nearly always - a file whose posts are labelled "Post 1", "Post 2" is not an
 * ambiguous case and should not be presented as one. The other dividers are
 * still there, behind a link, for when the guess is wrong.
 *
 * It was the other way round: four radio buttons named after the heuristics
 * that found them, which told the operator how the detection works and not
 * what to do.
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
  const [showOthers, setShowOthers] = useState(false)

  if (candidates.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        Nothing in this file marks where one post ends and the next begins, so it cannot be
        separated automatically. Ask for the posts in separate files, or with a line like
        &ldquo;Post 1&rdquo; above each one.
      </p>
    )
  }

  const preview = candidates.find((c) => c.strategy === chosen)
  const best = candidates[0]
  const others = candidates.filter((c) => c.strategy !== best.strategy)

  function run() {
    setError(null)
    startTransition(async () => {
      const r = await splitDocument(documentId, chosen!)
      if ('error' in r && r.error) setError(r.error)
    })
  }

  return (
    <div className="flex flex-col gap-3">
      {best.confident ? (
        <p className="text-sm">
          This file reads as <span className="font-medium">{best.posts.length} separate posts</span>
          , divided by {best.description}.
        </p>
      ) : (
        <p className="text-sm">
          This <em>might</em> be {best.posts.length} posts, but the only divider here is{' '}
          {best.description} — so this is a guess, and a wrong one cuts a single post into pieces.{' '}
          <span className="font-medium">Read the preview before splitting.</span> If it is one post,
          leave it as it is.
        </p>
      )}

      {preview && preview.posts[0] && (
        <div className="border-border bg-muted/30 rounded border p-3">
          <p className="text-muted-foreground mb-1 font-mono text-[10px] tracking-[0.12em] uppercase">
            {chosen === best.strategy ? 'First post would be' : 'First post with this divider'}
          </p>
          <p className="line-clamp-4 text-sm whitespace-pre-wrap">
            {preview.posts[0].slice(0, 300)}
          </p>
        </div>
      )}

      {showOthers && others.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <p className="text-muted-foreground text-sm">Divide it by something else:</p>
          {candidates.map((c) => (
            <label key={c.strategy} className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name={`strategy-${documentId}`}
                value={c.strategy}
                checked={chosen === c.strategy}
                onChange={() => setChosen(c.strategy)}
              />
              <span className="font-medium">
                {c.posts.length} post{c.posts.length === 1 ? '' : 's'}
              </span>
              <span className="text-muted-foreground">{c.description}</span>
            </label>
          ))}
        </div>
      )}

      {error && <p className="text-destructive text-sm">{error}</p>}

      <div className="flex items-center gap-4">
        <Button type="button" size="sm" onClick={run} disabled={pending || !chosen}>
          {pending
            ? 'Splitting…'
            : `Split into ${preview?.posts.length ?? 0} post${preview?.posts.length === 1 ? '' : 's'}`}
        </Button>

        {others.length > 0 && !showOthers && (
          <button
            type="button"
            onClick={() => setShowOthers(true)}
            className="text-muted-foreground hover:text-foreground text-xs"
          >
            That&rsquo;s not how it&rsquo;s divided
          </button>
        )}
      </div>
    </div>
  )
}
