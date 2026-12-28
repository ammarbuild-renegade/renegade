import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { ClientNav } from '@/components/workspace/client-nav'
import { ClientSwitcher } from '@/components/workspace/client-switcher'
import { MobileNav } from '@/components/workspace/mobile-nav'
import { SidebarNav } from '@/components/workspace/sidebar-nav'
import { SignOutButton } from '@/components/workspace/sign-out-button'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()

  // getClaims(), not getSession(). getSession() trusts the cookie without
  // revalidating it.
  //
  // proxy.ts already redirects a signed-out visitor, so this looks redundant.
  // It is not: Next's own documentation describes Proxy as an optimistic check
  // and explicitly not an authorisation layer. This is the check that actually
  // guards the data.
  const { data: claims } = await supabase.auth.getClaims()
  if (!claims?.claims) redirect('/login')

  // Signed in is not the same as being an operator. A client user has a real
  // session - Phase 5 gave them one - and without this check they land in the
  // operator's workspace: the client list, "Add client", the Brand Brain
  // navigation. The row-level policies mean most of it comes back empty, but
  // an empty operator workspace is still the wrong product, and CLAUDE.md rule
  // 9 is that a client sees only their own workspace.
  //
  // Checked here rather than at each route, because the hole is the layout:
  // every screen in this group inherits it.
  const userId = claims.claims.sub
  const { data: clientUser } = await supabase
    .from('client_users')
    .select('id')
    .eq('id', userId)
    .maybeSingle()

  if (clientUser) redirect('/portal')

  const email = typeof claims.claims.email === 'string' ? claims.claims.email : null

  // No .eq('operator_id', ...) here on purpose. The security rule in the
  // database already restricts this to the signed-in operator's clients.
  // Filtering again in the query would hide a broken policy rather than
  // expose it.
  const { data: clients } = await supabase.from('clients').select('id, name, company').order('name')

  // Shown on the Applications tab so an application that has been sitting
  // there is visible from any screen, rather than only when the operator
  // happens to open the queue.
  const { count: pending } = await supabase
    .from('applications')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'pending')

  return (
    <div className="bg-page flex min-h-screen">
      <aside className="border-border bg-card hidden w-64 shrink-0 flex-col border-r lg:flex">
        <div className="border-border flex h-16 items-center gap-2.5 border-b px-5">
          <Link href="/clients" className="flex items-center gap-2.5">
            <span className="bg-brand font-display flex h-8 w-8 items-center justify-center rounded-lg text-base font-semibold text-white">
              R
            </span>
            <span className="min-w-0">
              <span className="font-display block text-lg leading-none font-semibold">
                Renegade
              </span>
              <span className="text-muted-foreground mt-1 block font-mono text-xs tracking-[0.16em] uppercase">
                Operator
              </span>
            </span>
          </Link>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-5">
          <p className="text-muted-foreground mb-2 px-3 font-mono text-xs tracking-[0.15em] uppercase">
            Workspace
          </p>
          <SidebarNav counts={{ '/applications': pending ?? 0 }} />

          <p className="text-muted-foreground mt-7 mb-2 px-3 font-mono text-xs tracking-[0.15em] uppercase">
            Client
          </p>
          <div className="px-1">
            <ClientSwitcher clients={clients ?? []} />
          </div>
          <ClientNav />
        </div>

        {email && (
          <div className="border-border border-t p-3">
            <div className="flex items-center gap-2.5 px-2 py-1.5">
              <span className="bg-brand-soft text-brand flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono text-xs uppercase">
                {email.slice(0, 1)}
              </span>
              <span className="text-muted-foreground min-w-0 flex-1 truncate text-xs" title={email}>
                {email}
              </span>
            </div>
            <SignOutButton />
          </div>
        )}
      </aside>

      <div className="min-w-0 flex-1">
        {/* The sidebar is hidden below lg, so this carries the wordmark and
            the client switcher on a narrow screen. The operator side is a
            desktop tool, but a supervisor opening it on a laptop at 1280
            should not meet a page with no way back to the client list. */}
        <div className="lg:hidden">
          <header className="border-border bg-card flex h-14 items-center gap-2 border-b px-4">
            <Link href="/clients" className="flex shrink-0 items-center gap-2">
              <span className="bg-brand font-display flex h-7 w-7 items-center justify-center rounded-md text-sm font-semibold text-white">
                R
              </span>
              <span className="font-display hidden text-base font-semibold sm:inline">
                Renegade
              </span>
            </Link>

            <div className="mx-auto min-w-0 flex-1 px-1">
              <ClientSwitcher clients={clients ?? []} />
            </div>

            <MobileNav counts={{ '/applications': pending ?? 0 }} />
          </header>

          {/* The client's own screens. Only rendered inside /c/<id>, so an
              operator on a phone is not looking at seven links to a client
              they have not opened. */}
          <ClientNav variant="bar" />
        </div>

        <main className="px-6 py-8 lg:px-10">
          <div className="mx-auto w-full max-w-5xl">{children}</div>
        </main>
      </div>
    </div>
  )
}
