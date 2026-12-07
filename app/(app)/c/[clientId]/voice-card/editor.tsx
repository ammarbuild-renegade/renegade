'use client'

import { useState, useTransition } from 'react'
import { generateVoiceCard, saveVoiceCard } from './actions'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { formatDate } from '@/lib/format/date'

type PastPost = { id: string; content: string }

type Card = {
  sketch: string
  banned_structures: string[]
  gold_set_ids: string[]
  generated_at: string
  edited_at: string | null
} | null

/**
 * The Voice Card, editable.
 *
 * Everything here is a draft the operator corrects. A Voice Card you cannot
 * edit is a Voice Card you cannot fix, and the model is wrong often enough
 * that read-only would make this feature worthless.
 */
export function VoiceCardEditor({
  clientId,
  card,
  pastPosts,
  coldStart,
  strayGoldSetIds = 0,
}: {
  clientId: string
  card: Card
  pastPosts: PastPost[]
  coldStart: boolean
  /** Gold set entries that are no longer this client's own posts. */
  strayGoldSetIds?: number
}) {
  const [pending, startTransition] = useTransition()
  const [message, setMessage] = useState<string | null>(null)
  const [sketch, setSketch] = useState(card?.sketch ?? '')
  const [banned, setBanned] = useState<string[]>(card?.banned_structures ?? [])
  const [gold, setGold] = useState<string[]>(card?.gold_set_ids ?? [])
  const [draft, setDraft] = useState('')

  function run(fn: () => Promise<{ error?: string; ok?: boolean; dropped?: number }>) {
    setMessage(null)
    startTransition(async () => {
      const r = await fn()
      if (r.error) setMessage(r.error)
      else if (r.dropped) setMessage(`Saved. ${r.dropped} invalid gold set id(s) were discarded.`)
      else setMessage('Saved.')
    })
  }

  function toggleGold(id: string) {
    setGold((g) => (g.includes(id) ? g.filter((x) => x !== id) : [...g, id]))
  }

  if (!card) {
    return (
      <div className="border-border rounded-lg border border-dashed p-10 text-center">
        <h2 className="font-display mb-2 text-lg font-semibold">No Voice Card yet</h2>
        <p className="text-muted-foreground mx-auto mb-5 max-w-md text-sm">
          Built from the questionnaire and the client&rsquo;s own past posts. It describes how they
          write, and every post the system drafts is held against it.
        </p>
        {coldStart && (
          <p className="text-muted-foreground mx-auto mb-5 max-w-md text-sm italic">
            This client has fewer than five of their own posts, so there is no usable gold set. What
            you get will be voice <strong>direction</strong>, not voice matching.
          </p>
        )}
        <Button onClick={() => run(() => generateVoiceCard(clientId))} disabled={pending}>
          {pending ? 'Generating…' : 'Generate Voice Card'}
        </Button>
        {message && <p className="text-destructive mt-3 text-sm">{message}</p>}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      {strayGoldSetIds > 0 && (
        <div className="border-destructive/40 bg-destructive/5 rounded-lg border p-4">
          <p className="text-sm font-medium">
            {strayGoldSetIds} gold set {strayGoldSetIds === 1 ? 'entry is' : 'entries are'} no
            longer this client&rsquo;s own writing.
          </p>
          <p className="text-muted-foreground mt-1 text-sm">
            {strayGoldSetIds === 1 ? 'It has' : 'They have'} been dropped from the selection below.
            This happens when a document is retyped as a reference post &mdash; posts by a creator
            the client admires must never sit in the gold set, because the voice score would then
            measure the wrong person. Save to make the removal permanent, or regenerate once the
            client&rsquo;s own posts are uploaded.
          </p>
        </div>
      )}

      {coldStart && (
        <div className="border-border bg-muted/40 rounded-lg border p-4">
          <p className="text-sm font-medium">Voice direction, not voice matching.</p>
          <p className="text-muted-foreground mt-1 text-sm">
            Fewer than five of the client&rsquo;s own posts, so there is no usable gold set. Treat
            the voice-match score as not yet meaningful.
          </p>
        </div>
      )}

      <section>
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="font-display text-lg font-semibold">Voice sketch</h2>
          <span className="text-muted-foreground text-xs">
            {sketch.trim().split(/\s+/).filter(Boolean).length} words
          </span>
        </div>
        <p className="text-muted-foreground mb-2 text-sm">
          Prose describing the person, not a list of their settings. Aim for 200–300 words.
        </p>
        <Textarea
          value={sketch}
          onChange={(e) => setSketch(e.target.value)}
          rows={14}
          className="font-mono text-[13px]"
        />
      </section>

      <section>
        <h2 className="font-display mb-1 text-lg font-semibold">
          Banned structures{' '}
          <span className="text-muted-foreground text-sm font-normal">({banned.length})</span>
        </h2>
        <p className="text-muted-foreground mb-3 text-sm">
          Sentence shapes and formats, not only words — a model routes around a banned word but not
          a banned shape.
        </p>

        <ul className="mb-3 flex flex-col gap-1.5">
          {banned.map((b, i) => (
            <li key={i} className="flex items-start gap-2">
              <span className="flex-1 text-sm">{b}</span>
              <button
                type="button"
                onClick={() => setBanned((list) => list.filter((_, j) => j !== i))}
                className="text-muted-foreground hover:text-destructive text-xs"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>

        <div className="flex gap-2">
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder='e.g. No "Not X, but Y" construction in any form'
            maxLength={300}
          />
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              if (!draft.trim()) return
              setBanned((list) => [...list, draft.trim()])
              setDraft('')
            }}
          >
            Add
          </Button>
        </div>
      </section>

      <section>
        <h2 className="font-display mb-1 text-lg font-semibold">
          Gold set{' '}
          <span className="text-muted-foreground text-sm font-normal">({gold.length} of 5–8)</span>
        </h2>
        <p className="text-muted-foreground mb-3 text-sm">
          The client&rsquo;s own posts, included in every generation. Pick the most characteristic,
          not the best performing.
        </p>

        <ul className="flex max-h-96 flex-col gap-2 overflow-y-auto pr-1">
          {pastPosts.map((p) => (
            <li key={p.id}>
              <label className="border-border hover:bg-muted/40 flex cursor-pointer gap-3 rounded border p-3">
                <input
                  type="checkbox"
                  checked={gold.includes(p.id)}
                  onChange={() => toggleGold(p.id)}
                  className="mt-0.5"
                />
                <span className="line-clamp-3 flex-1 text-sm whitespace-pre-wrap">
                  {p.content.slice(0, 260)}
                </span>
              </label>
            </li>
          ))}
        </ul>
      </section>

      <div className="border-border flex flex-wrap items-center gap-3 border-t pt-4">
        <Button
          onClick={() =>
            run(() =>
              saveVoiceCard({ clientId, sketch, banned_structures: banned, gold_set_ids: gold })
            )
          }
          disabled={pending}
        >
          {pending ? 'Saving…' : 'Save changes'}
        </Button>

        <Button
          variant="outline"
          onClick={() => run(() => generateVoiceCard(clientId))}
          disabled={pending}
        >
          Regenerate
        </Button>

        {message && <span className="text-muted-foreground text-sm">{message}</span>}

        <span className="text-muted-foreground ml-auto text-xs">
          {card.edited_at
            ? `Edited ${formatDate(card.edited_at)}`
            : `Generated ${formatDate(card.generated_at)}, not yet edited`}
        </span>
      </div>

      <p className="text-muted-foreground text-xs">
        Regenerating replaces the sketch, the banned list and the gold set, and clears the edited
        mark. Your corrections will be lost.
      </p>
    </div>
  )
}
