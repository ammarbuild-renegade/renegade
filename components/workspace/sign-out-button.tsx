'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { LogOut } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

/**
 * Signing out.
 *
 * There was no way to do it. The only route out of a session was clearing
 * cookies by hand, which also made the two-operator isolation check - a
 * required test in CLAUDE.md - impossible to demonstrate in a browser without
 * a second profile.
 *
 * router.refresh() after the redirect so the Server Components re-run without
 * a session; without it the shell can render once more from cache with the
 * signed-in operator's clients still in it.
 */
export function SignOutButton() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true)
        await createClient().auth.signOut()
        router.push('/login')
        router.refresh()
      }}
      className="text-muted-foreground hover:bg-muted hover:text-foreground flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors"
    >
      <LogOut size={16} strokeWidth={1.75} />
      {busy ? 'Signing out…' : 'Sign out'}
    </button>
  )
}
