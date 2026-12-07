import { AlertTriangle } from 'lucide-react'
import type { ReactNode } from 'react'

/**
 * The failure state every screen needs.
 *
 * CLAUDE.md asks for error states that say what failed and what to do, and
 * there were three hand-rolled red boxes doing the first half of that. The
 * `children` slot carries the raw reason - usually a Postgres or provider
 * message - and `action` carries the way out, because a message with no next
 * step leaves the operator with nothing but the back button.
 *
 * The reason is rendered in mono: it is machine text, not prose, and showing
 * it as prose invites the operator to read it as an instruction to them.
 */
export function ErrorPanel({
  title,
  children,
  action,
}: {
  title: string
  children?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="border-destructive/30 bg-destructive/5 rounded-xl border p-5">
      <div className="flex gap-3">
        <AlertTriangle size={18} strokeWidth={1.75} className="text-destructive mt-0.5 shrink-0" />
        <div className="min-w-0">
          <h2 className="font-display font-semibold">{title}</h2>
          {children && (
            <p className="text-muted-foreground mt-1.5 font-mono text-xs break-words">{children}</p>
          )}
          {action && <div className="mt-4">{action}</div>}
        </div>
      </div>
    </div>
  )
}
