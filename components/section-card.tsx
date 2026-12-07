import type { ReactNode } from 'react'

/**
 * A bordered panel with a heading, used for the blocks inside a screen.
 *
 * The design brief asks for borders rather than shadows and one spacing
 * rhythm, and the screens had each picked their own padding and heading size.
 * The heading is the mono small-caps label rather than another display
 * heading, so a screen reads as one h1 and a set of labelled regions instead
 * of a stack of competing titles.
 */
export function SectionCard({
  title,
  description,
  action,
  children,
}: {
  title: string
  description?: ReactNode
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="border-border bg-card rounded-xl border p-5">
      <div className="mb-3 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-muted-foreground font-mono text-xs tracking-[0.15em] uppercase">
            {title}
          </h2>
          {description && (
            <p className="text-muted-foreground mt-2 max-w-prose text-sm">{description}</p>
          )}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {children}
    </section>
  )
}
