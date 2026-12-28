'use client'

import Link from 'next/link'
import { useParams, usePathname } from 'next/navigation'
import {
  AudioLines,
  ClipboardList,
  Compass,
  FileText,
  LayoutGrid,
  PenLine,
  Library,
  Mic,
  Target,
} from 'lucide-react'

/**
 * The eight screens inside one client's workspace.
 *
 * Until now the only way between them was a row of underlined links at the
 * bottom of the overview page, which meant every move between the Voice Card
 * and the pillars went back through the overview. The sidebar already holds
 * the client switcher, so the sections belong directly under it - switching
 * client keeps you on the same section, and the two controls read as one
 * thing.
 *
 * Rendered only when a client is active. `useParams` rather than parsing the
 * pathname, because the route already names the segment and a parsed path
 * breaks the day a route gains a prefix.
 *
 * The `bar` variant is the same links laid out horizontally, for the
 * mobile header where the sidebar is hidden. Without it a phone can open a
 * client and then reach none of their screens.
 */
const SECTIONS = [
  { segment: '', label: 'Overview', icon: LayoutGrid },
  { segment: 'material', label: 'Past posts', icon: FileText },
  { segment: 'voice-card', label: 'Voice Card', icon: AudioLines },
  { segment: 'blueprint', label: 'Blueprint', icon: Compass },
  { segment: 'vault', label: 'Knowledge Vault', icon: Library },
  { segment: 'pillars', label: 'Pillars', icon: Target },
  { segment: 'interview', label: 'Interview', icon: ClipboardList },
  { segment: 'interview-brief', label: 'Interview brief', icon: ClipboardList },
  { segment: 'interview', label: 'Interview', icon: Mic },
  { segment: 'posts', label: 'Posts', icon: PenLine },
] as const

export function ClientNav({ variant = 'sidebar' }: { variant?: 'sidebar' | 'bar' }) {
  const params = useParams<{ clientId?: string }>()
  const pathname = usePathname()
  const clientId = params.clientId

  if (!clientId) return null

  const bar = variant === 'bar'

  return (
    <nav
      className={
        bar
          ? 'border-border bg-card flex gap-1 overflow-x-auto border-b px-3 py-2'
          : 'mt-2 flex flex-col gap-0.5'
      }
    >
      {SECTIONS.map(({ segment, label, icon: Icon }) => {
        const href = segment ? `/c/${clientId}/${segment}` : `/c/${clientId}`
        const active = pathname === href

        return (
          <Link
            key={label}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={[
              bar
                ? 'flex shrink-0 items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm whitespace-nowrap'
                : 'flex items-center gap-3 rounded-lg px-3 py-1.5 text-sm',
              active
                ? 'bg-brand-soft text-brand font-medium'
                : 'text-foreground hover:bg-muted transition-colors',
            ].join(' ')}
          >
            <Icon size={16} strokeWidth={1.75} className={active ? '' : 'text-muted-foreground'} />
            {label}
          </Link>
        )
      })}
    </nav>
  )
}
