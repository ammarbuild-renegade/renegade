'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Users, Inbox, Settings } from 'lucide-react'

const LINKS = [
  { href: '/clients', label: 'Clients', icon: Users },
  { href: '/applications', label: 'Applications', icon: Inbox },
  { href: '/settings', label: 'Settings', icon: Settings },
] as const

/**
 * The operator's three destinations, with the current one marked.
 *
 * A client component only because it needs the pathname. Active state matters
 * more here than it looks: a client workspace is several screens deep and
 * without it the sidebar gives no clue where you are.
 *
 * `/c/<id>` counts as Clients - it is reached from there and the client
 * switcher below shows which one, so leaving every item unmarked inside a
 * workspace would be a third state nobody asked for.
 */
export function SidebarNav({ counts }: { counts?: Partial<Record<string, number>> }) {
  const pathname = usePathname()

  return (
    <nav className="flex flex-col gap-0.5">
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
            aria-current={active ? 'page' : undefined}
            className={
              active
                ? 'bg-brand-soft text-brand flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium'
                : 'text-foreground hover:bg-muted flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors'
            }
          >
            <Icon size={17} strokeWidth={1.75} className={active ? '' : 'text-muted-foreground'} />
            {label}
            {typeof count === 'number' && count > 0 && (
              <span
                className={
                  active
                    ? 'bg-card ml-auto rounded px-1.5 py-0.5 font-mono text-xs'
                    : 'text-muted-foreground bg-muted ml-auto rounded px-1.5 py-0.5 font-mono text-xs'
                }
              >
                {count}
              </span>
            )}
          </Link>
        )
      })}
    </nav>
  )
}
