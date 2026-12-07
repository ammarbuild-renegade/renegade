import { cn } from 'cn'

/**
 * One pill for every status in the product.
 *
 * CLAUDE.md names status pills as part of the visual specification, and the
 * post status flow (draft -> qa -> review -> approved -> scheduled ->
 * published) arrives in Phase 4 with six more of them. Writing the mapping
 * once now means those six do not each invent their own colour.
 *
 * The tone is deliberately narrow. The design brief allows roughly two
 * brand-coloured elements per screen, so a list of ten pills cannot be
 * crimson: `live` is the only toned state that uses the brand, and it is kept
 * for `review` - the one status that means someone is waiting on a person.
 */
const TONES = {
  neutral: 'border-border text-muted-foreground bg-muted',
  live: 'border-brand-line bg-brand-soft text-brand',
  warn: 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200',
  done: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200',
} as const

export type PillTone = keyof typeof TONES

/** Statuses the app stores today, plus the post flow Phase 4 will add. */
const STATUS_TONES: Record<string, PillTone> = {
  active: 'neutral',
  onboarding: 'warn',
  paused: 'neutral',
  archived: 'neutral',
  new: 'warn',
  accepted: 'done',
  rejected: 'neutral',
  draft: 'neutral',
  qa: 'warn',
  review: 'live',
  approved: 'done',
  scheduled: 'live',
  published: 'done',
}

export function StatusPill({
  status,
  tone,
  className,
}: {
  status: string
  tone?: PillTone
  className?: string
}) {
  const resolved = tone ?? STATUS_TONES[status.toLowerCase()] ?? 'neutral'

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 font-mono text-xs tracking-[0.1em] uppercase',
        TONES[resolved],
        className
      )}
    >
      {status}
    </span>
  )
}
