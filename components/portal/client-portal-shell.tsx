'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

export function ClientPortalShell({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  async function handleLogout() {
    setBusy(true)

    const supabase = createClient()
    const { error } = await supabase.auth.signOut()

    if (error) {
      setBusy(false)
      return
    }

    router.replace('/client-login')
    router.refresh()
  }

  return (
    <div className="bg-background min-h-screen">
      {/* Sidebar */}
      <aside className="bg-card fixed inset-y-0 left-0 hidden w-64 border-r p-6 md:flex md:flex-col">
        <Link href="/portal" className="mb-10">
          <h2 className="text-2xl font-bold tracking-tight">RENEGADE</h2>
          <p className="text-muted-foreground mt-1 text-xs">Client workspace</p>
        </Link>

        <p className="text-muted-foreground mb-3 text-xs font-semibold tracking-wider uppercase">
          Workspace
        </p>

        <nav className="space-y-2">
          <Link
            href="/portal"
            className="bg-primary/10 text-primary block rounded-lg px-4 py-3 text-sm font-medium"
          >
            Dashboard
          </Link>

          <Link
            href="/portal#posts"
            className="text-muted-foreground hover:bg-muted hover:text-foreground block rounded-lg px-4 py-3 text-sm transition-colors"
          >
            Your posts
          </Link>
        </nav>

        <div className="mt-auto">
          <button
            onClick={handleLogout}
            disabled={busy}
            className="hover:bg-muted w-full rounded-lg border px-4 py-3 text-left text-sm font-medium transition-colors disabled:opacity-50"
          >
            {busy ? 'Signing out...' : 'Sign out'}
          </button>

          <p className="text-muted-foreground mt-4 text-xs">RENEGADE Client Portal</p>
        </div>
      </aside>

      {/* Main content */}
      <div className="md:pl-64">
        {/* Mobile header */}
        <header className="bg-card flex items-center justify-between border-b px-5 py-4 md:hidden">
          <Link href="/portal" className="font-bold tracking-tight">
            RENEGADE
          </Link>

          <button
            onClick={handleLogout}
            disabled={busy}
            className="text-muted-foreground text-sm font-medium"
          >
            {busy ? 'Signing out...' : 'Sign out'}
          </button>
        </header>

        {children}
      </div>
    </div>
  )
}
