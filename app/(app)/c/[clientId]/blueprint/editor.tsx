'use client'

import { useState, useTransition } from 'react'
import { Compass, Plus, RotateCcw, Save, Sparkles, X } from 'lucide-react'
import { generateBlueprint, saveBlueprint } from './actions'
import { EmptyState } from '@/components/empty-state'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { formatDate } from '@/lib/format/date'

type Blueprint = {
  positioning: string
  audience: string
  point_of_view: string[]
  generated_at: string
  edited_at: string | null
} | null

/**
 * The Blueprint, editable.
 *
 * What the client stands for. The Voice Card next door is how they sound, and
 * the two are kept apart on purpose - a Blueprint that starts describing tone
 * means the prompt has drifted.
 */
export function BlueprintEditor({
  clientId,
  blueprint,
}: {
  clientId: string
  blueprint: Blueprint
}) {
  const [pending, startTransition] = useTransition()
  const [message, setMessage] = useState<string | null>(null)
  const [positioning, setPositioning] = useState(blueprint?.positioning ?? '')
  const [audience, setAudience] = useState(blueprint?.audience ?? '')
  const [pov, setPov] = useState<string[]>(blueprint?.point_of_view ?? [])
  const [draft, setDraft] = useState('')

  function run(fn: () => Promise<{ error?: string; ok?: boolean }>) {
    setMessage(null)
    startTransition(async () => {
      const r = await fn()
      setMessage(r.error ?? 'Saved.')
    })
  }

  if (!blueprint) {
    return (
      <EmptyState
        icon={Compass}
        title="No Blueprint yet"
        action={
          <>
            <Button onClick={() => run(() => generateBlueprint(clientId))} disabled={pending}>
              <Sparkles size={16} strokeWidth={1.75} />
              {pending ? 'Generating…' : 'Generate Blueprint'}
            </Button>
            {message && <p className="text-destructive mt-3 text-sm">{message}</p>}
          </>
        }
      >
        Built from the questionnaire, the client&rsquo;s own posts and the creators they admire. It
        is what they stand for &mdash; the positions the content argues from.
      </EmptyState>
    )
  }

  const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length

  return (
    <div className="flex flex-col gap-6">
      <section>
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="font-display text-lg font-semibold">Positioning</h2>
          <span className="text-muted-foreground text-xs">{words(positioning)} words</span>
        </div>
        <p className="text-muted-foreground mb-2 text-sm">
          What they are known for, and what makes the claim credible. If a competitor could copy the
          sentence without it becoming false, it is not positioning yet.
        </p>
        <Textarea value={positioning} onChange={(e) => setPositioning(e.target.value)} rows={6} />
      </section>

      <section>
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="font-display text-lg font-semibold">Audience</h2>
          <span className="text-muted-foreground text-xs">{words(audience)} words</span>
        </div>
        <p className="text-muted-foreground mb-2 text-sm">
          One reader, concretely. The situation they are in, and who the client does
          <em> not</em> want to attract.
        </p>
        <Textarea value={audience} onChange={(e) => setAudience(e.target.value)} rows={6} />
      </section>

      <section>
        <h2 className="font-display mb-1 text-lg font-semibold">
          Point of view{' '}
          <span className="text-muted-foreground text-sm font-normal">({pov.length})</span>
        </h2>
        <p className="text-muted-foreground mb-3 text-sm">
          Claims the client would defend. If nobody in their industry could disagree with it, it is
          not a point of view.
        </p>

        <ul className="mb-3 flex flex-col gap-2">
          {pov.map((p, i) => (
            <li key={i} className="flex items-start gap-2">
              <Textarea
                value={p}
                onChange={(e) =>
                  setPov((list) => list.map((x, j) => (j === i ? e.target.value : x)))
                }
                rows={2}
                className="flex-1"
              />
              <button
                type="button"
                aria-label="Remove this point of view"
                onClick={() => setPov((list) => list.filter((_, j) => j !== i))}
                className="text-muted-foreground/60 hover:text-destructive hover:bg-muted mt-1.5 shrink-0 rounded p-1 transition-colors"
              >
                <X size={14} strokeWidth={2} />
              </button>
            </li>
          ))}
        </ul>

        <div className="flex gap-2">
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="e.g. Posting daily without an offer is just unpaid work"
            maxLength={600}
          />
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              if (!draft.trim()) return
              setPov((list) => [...list, draft.trim()])
              setDraft('')
            }}
          >
            <Plus size={15} strokeWidth={2} />
            Add
          </Button>
        </div>
      </section>

      <div className="border-border flex flex-wrap items-center gap-3 border-t pt-4">
        <Button
          onClick={() =>
            run(() => saveBlueprint({ clientId, positioning, audience, point_of_view: pov }))
          }
          disabled={pending}
        >
          <Save size={16} strokeWidth={1.75} />
          {pending ? 'Saving…' : 'Save changes'}
        </Button>

        <Button
          variant="outline"
          onClick={() => run(() => generateBlueprint(clientId))}
          disabled={pending}
        >
          <RotateCcw size={16} strokeWidth={1.75} />
          Regenerate
        </Button>

        {message && <span className="text-muted-foreground text-sm">{message}</span>}

        <span className="text-muted-foreground ml-auto text-xs">
          {blueprint.edited_at
            ? `Edited ${formatDate(blueprint.edited_at)}`
            : `Generated ${formatDate(blueprint.generated_at)}, not yet edited`}
        </span>
      </div>

      <p className="text-muted-foreground text-xs">
        Regenerating replaces all three sections and clears the edited mark. Your corrections will
        be lost.
      </p>
    </div>
  )
}
