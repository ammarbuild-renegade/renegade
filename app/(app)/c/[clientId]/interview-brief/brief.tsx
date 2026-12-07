'use client'

import { useState, useTransition } from 'react'
import { Check, ClipboardList, Copy, Printer, RotateCcw, Sparkles } from 'lucide-react'
import { generateBrief, type Brief } from './actions'
import { EmptyState } from '@/components/empty-state'
import { Button } from '@/components/ui/button'

/**
 * The sheet the operator walks into the interview holding.
 *
 * Held in component state, not in the database - see the note in actions.ts.
 * Leaving this page loses it, which is correct: the next interview wants a
 * fresh one.
 */
export function InterviewBrief({ clientId, clientName }: { clientId: string; clientName: string }) {
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [brief, setBrief] = useState<Brief | null>(null)
  const [copied, setCopied] = useState(false)

  function generate() {
    setError(null)
    setCopied(false)
    startTransition(async () => {
      const r = await generateBrief(clientId)
      if (r.error) setError(r.error)
      else setBrief(r.brief ?? null)
    })
  }

  function asText(b: Brief) {
    return [
      `Interview brief — ${clientName}`,
      '',
      'THEMES',
      ...b.themes.map((t, i) => `${i + 1}. ${t}`),
      '',
      'QUESTIONS',
      ...b.questions.map((q, i) => `${i + 1}. ${q}`),
      '',
      'GAPS — what the form did not tell us',
      ...b.gaps.map((g) => `- ${g}`),
    ].join('\n')
  }

  if (!brief) {
    return (
      <EmptyState
        icon={ClipboardList}
        title="Generate the brief"
        action={
          <>
            <Button onClick={generate} disabled={pending}>
              <Sparkles size={16} strokeWidth={1.75} />
              {pending ? 'Generating…' : 'Generate brief'}
            </Button>
            {error && <p className="text-destructive mt-3 text-sm">{error}</p>}
          </>
        }
      >
        Themes worth the time, questions to ask out loud, and the gaps the onboarding form left
        behind. Generated fresh each time and not saved &mdash; the next interview wants a new one.
      </EmptyState>
    )
  }

  return (
    <div className="flex flex-col gap-8">
      <section>
        <h2 className="font-display mb-1 text-lg font-semibold">Themes</h2>
        <p className="text-muted-foreground mb-3 text-sm">
          Most time to the first. Running out at the bottom is the intended outcome.
        </p>
        <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm">
          {brief.themes.map((t, i) => (
            <li key={i}>{t}</li>
          ))}
        </ol>
      </section>

      <section>
        <h2 className="font-display mb-1 text-lg font-semibold">Questions</h2>
        <p className="text-muted-foreground mb-3 text-sm">
          Say them as written. These include the voice questions the form deliberately left out.
        </p>
        <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm">
          {brief.questions.map((q, i) => (
            <li key={i}>{q}</li>
          ))}
        </ol>
      </section>

      <section>
        <h2 className="font-display mb-1 text-lg font-semibold">Gaps</h2>
        <p className="text-muted-foreground mb-3 text-sm">
          What the material does not tell us, and what it blocks later. The most useful part of this
          sheet.
        </p>
        <ul className="flex flex-col gap-3">
          {brief.gaps.map((g, i) => (
            <li key={i} className="border-brand/40 border-l-2 pl-3 text-sm">
              {g}
            </li>
          ))}
        </ul>
      </section>

      <div className="border-border flex flex-wrap items-center gap-3 border-t pt-4 print:hidden">
        <Button
          variant="outline"
          onClick={async () => {
            await navigator.clipboard.writeText(asText(brief))
            setCopied(true)
          }}
        >
          {copied ? <Check size={16} strokeWidth={2} /> : <Copy size={16} strokeWidth={1.75} />}
          {copied ? 'Copied' : 'Copy as text'}
        </Button>
        <Button variant="outline" onClick={() => window.print()}>
          <Printer size={16} strokeWidth={1.75} />
          Print
        </Button>
        <Button variant="outline" onClick={generate} disabled={pending}>
          <RotateCcw size={16} strokeWidth={1.75} />
          {pending ? 'Generating…' : 'Regenerate'}
        </Button>
        {error && <span className="text-destructive text-sm">{error}</span>}
      </div>
    </div>
  )
}
