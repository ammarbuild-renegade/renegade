'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { Button } from '@/components/ui/button'
import { ErrorPanel } from '@/components/error-panel'
import { SectionCard } from '@/components/section-card'
import { Skeleton } from '@/components/ui/skeleton'
import { generatePost, suggestPosts, type BatchSummary } from './actions'

export type ComposePillar = { id: string; name: string; r3_objective: string }
export type ComposeItem = {
  id: string
  content: string
  category: string | null
  quote: string | null
}

/**
 * Choosing what a post is made of, then writing it.
 *
 * The two choices are deliberately separate things. The pillar is strategy -
 * what this post is for - and the vault items are substance. CLAUDE.md is
 * explicit that the substance is chosen by the operator rather than retrieved
 * by similarity: only the style half of generation uses retrieval.
 *
 * The quote is shown under every item because that is what the operator is
 * actually choosing between. The paraphrase is the model's summary of a point;
 * the quote is what the client said, and it is the thing that ends up
 * traceable from the finished post.
 */
export function Compose({
  clientId,
  pillars,
  items,
}: {
  clientId: string
  pillars: ComposePillar[]
  items: ComposeItem[]
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [pillarId, setPillarId] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [partial, setPartial] = useState<{ postId: string; failed: string[] } | null>(null)

  // The suggested path keeps its own pending flag rather than sharing the one
  // above. Both run a generation and both disable the form, but only one of
  // them should put a skeleton where the drafts go.
  const [suggesting, startSuggesting] = useTransition()
  const [suggestions, setSuggestions] = useState<BatchSummary[] | null>(null)
  const [suggestError, setSuggestError] = useState<string | null>(null)

  function suggest() {
    setSuggestError(null)
    startSuggesting(async () => {
      const result = await suggestPosts(clientId)
      if (result.error) {
        setSuggestError(result.error)
        return
      }
      // Appended, not replaced: clicking again means "more", and the posts
      // from the first click still exist. Replacing the list would hide work
      // the operator has already paid for.
      setSuggestions((prev) => [...(prev ?? []), ...(result.results ?? [])])
      router.refresh()
    })
  }

  /**
   * A cap this form imposes, not one writePost enforces - the writer accepts
   * any number above zero. Twelve because a post is one idea with support,
   * and past roughly that many the prompt is being handed a summary of the
   * whole interview, which produces a post about everything and nothing.
   * The action validates the same number, so the limit holds if this form is
   * bypassed.
   */
  const MAX_ITEMS = 12
  const atLimit = selected.length >= MAX_ITEMS

  function toggle(id: string) {
    setSelected((prev) =>
      prev.includes(id)
        ? prev.filter((i) => i !== id)
        : prev.length < MAX_ITEMS
          ? [...prev, id]
          : prev
    )
  }

  function generate() {
    setError(null)
    setPartial(null)

    start(async () => {
      const result = await generatePost({ clientId, pillarId, povIds: selected })

      if (result.error || !result.postId) {
        setError(result.error ?? 'The post could not be written.')
        return
      }

      // A provider produced nothing. The post exists and is worth keeping -
      // one good draft is still a draft - but redirecting would leave the
      // operator looking at a comparison screen with nothing to compare and
      // no reason given, so the reason is given here first.
      if (result.failed && result.failed.length > 0) {
        setPartial({ postId: result.postId, failed: result.failed })
        return
      }

      // Straight to the comparison screen. The drafts are the point, and
      // leaving the operator on this form to find them would be a step for
      // nothing.
      router.push(`/c/${clientId}/posts/${result.postId}`)
    })
  }

  const ready = pillarId !== '' && selected.length > 0

  return (
    <div className="space-y-6">
      {error && (
        <ErrorPanel title="The post was not written">
          {error}
          <span className="text-muted-foreground mt-2 block text-sm">
            Nothing was saved — a failed generation leaves no partial post behind.
          </span>
        </ErrorPanel>
      )}

      <SectionCard
        title="Write from the interview"
        description="Reads what this client said, picks the arguments worth making, and writes one post for each. Click again for more."
      >
        {suggestError && (
          <ErrorPanel title="No posts were written">
            {suggestError}
            <span className="text-muted-foreground mt-2 block text-sm">
              Nothing was saved — a failed generation leaves no partial post behind.
            </span>
          </ErrorPanel>
        )}

        {suggestions && suggestions.length > 0 && (
          <ul className="divide-border mb-4 divide-y">
            {suggestions.map((s, i) => (
              <li key={`${s.angle}-${i}`} className="py-3">
                <span className="text-muted-foreground block text-xs uppercase">
                  {s.r3Objective} · {s.pillarName}
                </span>
                <span className="mt-1 block text-sm">{s.angle}</span>
                <span className="text-muted-foreground mt-1 block text-sm italic">
                  {s.rationale}
                </span>

                {s.error ? (
                  <span className="text-destructive mt-1 block text-sm">{s.error}</span>
                ) : (
                  <>
                    {s.failed.length > 0 && (
                      <span className="text-muted-foreground mt-1 block text-sm">
                        Only one model produced a draft — {s.failed.join('; ')}
                      </span>
                    )}
                    <Button
                      variant="outline"
                      className="mt-2"
                      onClick={() => router.push(`/c/${clientId}/posts/${s.postId}`)}
                    >
                      Read it
                    </Button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}

        {suggesting ? (
          <div className="space-y-4">
            <p className="text-muted-foreground text-sm">
              Reading the interview, choosing the arguments, then writing each one. About a minute.
            </p>
            {[0, 1, 2].map((i) => (
              <div key={i} className="space-y-2">
                <Skeleton className="h-3 w-32" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-3 w-4/6" />
              </div>
            ))}
          </div>
        ) : (
          <Button onClick={suggest} disabled={pending || suggesting}>
            {suggestions && suggestions.length > 0 ? 'Suggest more' : 'Suggest posts'}
          </Button>
        )}
      </SectionCard>

      <div className="border-border border-t pt-6">
        <h2 className="text-sm font-medium">Or choose it yourself</h2>
        <p className="text-muted-foreground mt-1 text-sm">
          Pick the pillar and the material, and get two drafts of one post to compare.
        </p>
      </div>

      <SectionCard title="Pillar" description="What this post is for.">
        <select
          value={pillarId}
          onChange={(e) => setPillarId(e.target.value)}
          disabled={pending || suggesting}
          aria-label="Which pillar this post serves"
          className="border-border bg-background w-full rounded-lg border px-3 py-2 text-sm"
        >
          <option value="">Choose a pillar…</option>
          {pillars.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} — {p.r3_objective}
            </option>
          ))}
        </select>
      </SectionCard>

      <SectionCard
        title="What it is built from"
        description={`Chosen deliberately, not retrieved by similarity. ${selected.length} of ${MAX_ITEMS} selected.`}
      >
        <ul className="divide-border divide-y">
          {items.map((item) => {
            const checked = selected.includes(item.id)
            return (
              <li key={item.id} className="py-3">
                <label className="flex cursor-pointer items-start gap-3">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggle(item.id)}
                    disabled={pending || (atLimit && !checked)}
                    className="mt-1"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm">{item.content}</span>
                    {item.quote ? (
                      <span className="text-muted-foreground mt-1 block text-sm italic">
                        “{item.quote}”
                      </span>
                    ) : (
                      // A vault item with no quote cannot be traced back to
                      // anything the client said, and a post built on it
                      // cannot either. Flagged rather than hidden.
                      <span className="text-destructive mt-1 block text-sm">
                        No quote on this item — nothing in the transcript backs it.
                      </span>
                    )}
                    {item.category && (
                      <span className="text-muted-foreground mt-1 block text-xs uppercase">
                        {item.category}
                      </span>
                    )}
                  </span>
                </label>
              </li>
            )
          })}
        </ul>
      </SectionCard>

      {partial && (
        <ErrorPanel title="Only one model produced a draft">
          <ul className="list-disc space-y-1 pl-4 text-sm">
            {partial.failed.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
          <span className="mt-2 block text-sm">
            The post was written from the draft that did arrive. There is nothing to compare it
            against, so the selection log records no choice for it.
          </span>
          <Button
            variant="outline"
            className="mt-3"
            onClick={() => router.push(`/c/${clientId}/posts/${partial.postId}`)}
          >
            Open the post
          </Button>
        </ErrorPanel>
      )}

      {pending ? (
        <SectionCard
          title="Writing two drafts"
          description="Both models are writing from the same input. This takes a few seconds."
        >
          <div className="grid gap-4 md:grid-cols-2">
            {[0, 1].map((i) => (
              <div key={i} className="space-y-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-5/6" />
                <Skeleton className="h-3 w-4/6" />
              </div>
            ))}
          </div>
        </SectionCard>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={generate} disabled={!ready || suggesting}>
            Write two drafts
          </Button>
          {!ready && (
            <p className="text-muted-foreground text-sm">
              Pick a pillar and at least one thing the client said.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
