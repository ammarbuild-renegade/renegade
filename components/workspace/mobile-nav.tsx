'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Inbox, Settings, Users } from 'lucide-react'

/**
 * The three workspace destinations as icons, for the header that replaces the
 * sidebar below `lg`.
 *
 * Icon-only on purpose: the header has to hold the wordmark, the client
 * switcher and these at 375px. Each carries an aria-label, so the names are
 * still there for a screen reader and on hover. The pending-applications
 * count becomes a dot rather than a number - there is no room for a badge,
 * and "there is something waiting" is the part that matters.
 */
const LINKS = [
  { href: '/clients', label: 'Clients', icon: Users },
  { href: '/applications', label: 'Applications', icon: Inbox },
  { href: '/settings', label: 'Settings', icon: Settings },
] as const

export function MobileNav({ counts }: { counts?: Partial<Record<string, number>> }) {
  const pathname = usePathname()

  return (
    <nav className="flex items-center gap-0.5">
      {LINKS.map(({ href, label, icon: Icon }) => {
        const active =
          pathname === href ||
          pathname.startsWith(`${href}/`) ||
          (href === '/clients' && pathname.startsWith('/c/'))
        const count = counts?.[href]

        return (
          <Link
            key={href}
            href={href}
            aria-label={label}
            title={label}
            aria-current={active ? 'page' : undefined}
            className={
              active
                ? 'bg-brand-soft text-brand relative rounded-lg p-2'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground relative rounded-lg p-2 transition-colors'
            }
          >
            <Icon size={18} strokeWidth={1.75} />
            {typeof count === 'number' && count > 0 && (
              <span className="bg-brand absolute top-1 right-1 h-1.5 w-1.5 rounded-full" />
            )}
          </Link>
        )
      })}
    </nav>
  )
}
