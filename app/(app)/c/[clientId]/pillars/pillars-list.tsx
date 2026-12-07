'use client'

import { useState, useTransition } from 'react'
import { Pencil, RotateCcw, Sparkles, Target, Trash2 } from 'lucide-react'
import { deletePillar, generatePillars, reorderPillars, savePillar } from './actions'
import { EmptyState } from '@/components/empty-state'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'

const OBJECTIVES = ['Reach', 'Resonance', 'Revenue'] as const
type Objective = (typeof OBJECTIVES)[number]

export type Pillar = {
  id: string
  name: string
  description: string
  r3_objective: Objective
  evidence: string
}

const OBJECTIVE_HELP: Record<Objective, string> = {
  Reach: 'Written to travel, past the existing audience.',
  Resonance: 'Written for the people already watching.',
  Revenue: 'Written to start conversations that can become clients.',
}

/**
 * The pillar set.
 *
 * Evidence is shown on every row, not hidden behind an expander. The operator
 * is meant to read the quote and decide whether the pillar earned its place -
 * which they will not do if it takes a click to see.
 */
export function PillarsList({
  clientId,
  pillars,
  canGenerate,
}: {
  clientId: string
  pillars: Pillar[]
  canGenerate: boolean
}) {
  const [pending, startTransition] = useTransition()
  const [message, setMessage] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState<Pillar | null>(null)

  function run(fn: () => Promise<{ error?: string; ok?: boolean; dropped?: number }>) {
    setMessage(null)
    startTransition(async () => {
      const r = await fn()
      if (r.error) setMessage(r.error)
      else if (r.dropped)
        setMessage(`Saved. ${r.dropped} pillar(s) came back without evidence and were dropped.`)
      else setEditing(null)
    })
  }

  function move(index: number, by: number) {
    const next = [...pillars]
    const target = index + by
    if (target < 0 || target >= next.length) return
    ;[next[index], next[target]] = [next[target], next[index]]
    run(() =>
      reorderPillars(
        clientId,
        next.map((p) => p.id)
      )
    )
  }

  if (pillars.length === 0) {
    return (
      <EmptyState
        icon={Target}
        title="No pillars yet"
        note={
          !canGenerate
            ? 'There is nothing to ground pillars in yet. Generate the Blueprint, or add vault items from the first interview, then come back.'
            : undefined
        }
        action={
          <>
            <Button
              onClick={() => run(() => generatePillars(clientId))}
              disabled={pending || !canGenerate}
            >
              <Sparkles size={16} strokeWidth={1.75} />
              {pending ? 'Generating…' : 'Generate pillars'}
            </Button>
            {message && <p className="text-destructive mt-3 text-sm">{message}</p>}
          </>
        }
      >
        Three to five subjects this client writes about, each one quoting a line from their
        questionnaire or the vault that justifies it.
      </EmptyState>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-3">
        {pillars.map((p, i) => (
          <li key={p.id} className="border-border rounded-lg border p-4">
            {editing === p.id && draft ? (
              <div className="flex flex-col gap-3">
                <div>
                  <label className="mb-1 block text-sm font-medium">Name</label>
                  <Input
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    maxLength={120}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium">Description</label>
                  <Textarea
                    value={draft.description}
                    onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                    rows={4}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium">Objective</label>
                  <div className="flex flex-wrap gap-2">
                    {OBJECTIVES.map((o) => (
                      <button
                        key={o}
                        type="button"
                        onClick={() => setDraft({ ...draft, r3_objective: o })}
                        title={OBJECTIVE_HELP[o]}
                        className={`rounded-full border px-3 py-1 text-xs ${
                          draft.r3_objective === o
                            ? 'border-brand bg-brand/10 text-brand'
                            : 'border-border text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {o}
                      </button>
                    ))}
                  </div>
                  <p className="text-muted-foreground mt-1 text-xs">
                    {OBJECTIVE_HELP[draft.r3_objective]}
                  </p>
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium">
                    Evidence <span className="text-muted-foreground font-normal">(required)</span>
                  </label>
                  <Textarea
                    value={draft.evidence}
                    onChange={(e) => setDraft({ ...draft, evidence: e.target.value })}
                    rows={3}
                  />
                  <p className="text-muted-foreground mt-1 text-xs">
                    The client&rsquo;s own line. A pillar you cannot quote for should be deleted,
                    not kept.
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <Button
                    disabled={pending || !draft.evidence.trim() || !draft.name.trim()}
                    onClick={() => run(() => savePillar({ ...draft, clientId, id: p.id }))}
                  >
                    {pending ? 'Saving…' : 'Save'}
                  </Button>
                  <Button variant="outline" onClick={() => setEditing(null)} disabled={pending}>
                    Cancel
                  </Button>
                  {message && <span className="text-destructive text-sm">{message}</span>}
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-3">
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-base font-semibold">{p.name}</h3>
                    <span
                      title={OBJECTIVE_HELP[p.r3_objective]}
                      className="border-border text-muted-foreground rounded-full border px-2 py-0.5 font-mono text-xs tracking-[0.12em] uppercase"
                    >
                      {p.r3_objective}
                    </span>
                  </div>

                  <p className="text-muted-foreground mt-2 text-sm">{p.description}</p>

                  <blockquote className="border-brand/40 mt-3 border-l-2 pl-3 text-sm italic">
                    {p.evidence}
                  </blockquote>
                </div>

                <div className="flex shrink-0 flex-col items-end gap-1">
                  <button
                    type="button"
                    className="text-muted-foreground hover:text-foreground text-xs disabled:opacity-40"
                    disabled={pending || i === 0}
                    onClick={() => move(i, -1)}
                  >
                    Up
                  </button>
                  <button
                    type="button"
                    className="text-muted-foreground hover:text-foreground text-xs disabled:opacity-40"
                    disabled={pending || i === pillars.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    Down
                  </button>
                  <button
                    type="button"
                    className="text-muted-foreground hover:text-foreground hover:bg-muted inline-flex items-center gap-1.5 rounded px-1.5 py-1 text-xs transition-colors"
                    onClick={() => {
                      setEditing(p.id)
                      setDraft(p)
                      setMessage(null)
                    }}
                  >
                    <Pencil size={13} strokeWidth={1.75} />
                    Edit
                  </button>
                  <button
                    type="button"
                    className="text-muted-foreground hover:text-destructive hover:bg-muted inline-flex items-center gap-1.5 rounded px-1.5 py-1 text-xs transition-colors"
                    disabled={pending}
                    onClick={() => run(() => deletePillar(clientId, p.id))}
                  >
                    <Trash2 size={13} strokeWidth={1.75} />
                    Delete
                  </button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>

      <div className="border-border flex flex-wrap items-center gap-3 border-t pt-4">
        <Button
          variant="outline"
          onClick={() => run(() => generatePillars(clientId))}
          disabled={pending}
        >
          <RotateCcw size={16} strokeWidth={1.75} />
          {pending ? 'Generating…' : 'Regenerate the whole set'}
        </Button>
        {!editing && message && <span className="text-muted-foreground text-sm">{message}</span>}
        <span className="text-muted-foreground ml-auto text-xs">
          {pillars.length} pillar{pillars.length === 1 ? '' : 's'}
        </span>
      </div>

      <p className="text-muted-foreground text-xs">
        Regenerating replaces every pillar, including the ones you have edited.
      </p>
    </div>
  )
}
