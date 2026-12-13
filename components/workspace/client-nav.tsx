'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const navItems = [
  { label: 'Overview', path: '' },
  { label: 'Brand Profile', path: '/brand-profile' },
  { label: 'Interview', path: '/interview' },
  { label: 'Knowledge Vault', path: '/knowledge-vault' },
  { label: 'Content Studio', path: '/content-studio' },
  { label: 'Approvals', path: '/approvals' },
  { label: 'Onboarding', path: '/onboarding' },
]

export function ClientNav({ clientId }: { clientId: string }) {
  const pathname = usePathname()
  const basePath = `/c/${clientId}`

  return (
    <nav className="mb-8 overflow-x-auto border-b border-[#E8E4E0]">
      <div className="flex min-w-max gap-6">
        {navItems.map((item) => {
          const href = `${basePath}${item.path}`
          const isActive =
            item.path === ''
              ? pathname === basePath
              : pathname === href || pathname.startsWith(`${href}/`)

          return (
            <Link
              key={item.label}
              href={href}
              className={`border-b-2 px-1 pb-3 text-sm font-medium transition-colors ${
                isActive
                  ? 'border-[#A82B45] text-[#A82B45]'
                  : 'border-transparent text-[#89817E] hover:text-[#252326]'
              }`}
            >
              {item.label}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
