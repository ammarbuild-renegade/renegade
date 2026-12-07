import type { ReactNode } from 'react'

/**
 * The top of every screen, so they stop drifting apart.
 *
 * Each page had hand-rolled its own h1 and paragraph with its own sizes and
 * margins. One component means one spacing rhythm, one type scale, and one
 * place to change the pattern.
 *
 * The eyebrow is the mono small-caps motif from the landing page, and it is
 * also the only brand-coloured element on most screens - the design brief
 * allows about two per screen, and this one is usually the first.
 */
export function PageHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string
  title: string
  description?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div className="min-w-0">
        {eyebrow && (
          <p className="text-brand mb-2 font-mono text-xs tracking-[0.18em] uppercase">{eyebrow}</p>
        )}
        <h1 className="font-display text-2xl font-semibold tracking-tight">{title}</h1>
        {description && (
          <p className="text-muted-foreground mt-2 max-w-prose text-sm">{description}</p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}
