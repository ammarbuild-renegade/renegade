import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

/**
 * The empty state every list needs.
 *
 * CLAUDE.md requires one on every screen, with a next action rather than a
 * blank panel, and there were five hand-rolled dashed boxes doing it slightly
 * differently. The icon is what makes it read as a designed state rather than
 * a page that failed to load.
 *
 * `note` is for the thing the operator should know before acting - the
 * cold-start warning, or why there is nothing to generate from yet. It sits
 * below the body and above the action, in italic, because it qualifies the
 * action rather than describing the screen.
 */
export function EmptyState({
  icon: Icon,
  title,
  children,
  note,
  action,
}: {
  icon: LucideIcon
  title: string
  children?: ReactNode
  note?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="border-border bg-card rounded-xl border border-dashed px-6 py-12 text-center">
      <div className="bg-muted text-muted-foreground mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-full">
        <Icon size={20} strokeWidth={1.75} />
      </div>

      <h2 className="font-display mb-2 text-lg font-semibold">{title}</h2>

      {children && <p className="text-muted-foreground mx-auto max-w-md text-sm">{children}</p>}

      {note && <p className="text-muted-foreground mx-auto mt-3 max-w-md text-sm italic">{note}</p>}

      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
