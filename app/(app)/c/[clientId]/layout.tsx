import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChevronRight } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'

/**
 * The client workspace shell.
 *
 * This used to render the client's name as an h1, which meant every screen
 * underneath it had two headings - the client's name and the section's own -
 * and no screen's h1 was its actual subject. It is now a breadcrumb: it says
 * which client you are inside and gets you back to the list, and the page
 * below it owns the only h1.
 */
export default async function ClientLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ clientId: string }>
}) {
  const { clientId } = await params
  const supabase = await createClient()

  const { data: client } = await supabase
    .from('clients')
    .select('id, name, company')
    .eq('id', clientId)
    .single()

  if (!client) notFound()

  return (
    <>
      <nav
        aria-label="Breadcrumb"
        className="text-muted-foreground mb-5 flex items-center gap-1 font-mono text-xs tracking-[0.1em] uppercase"
      >
        <Link href="/clients" className="hover:text-foreground transition-colors">
          Clients
        </Link>
        <ChevronRight size={13} strokeWidth={1.75} className="opacity-50" />
        <span className="text-foreground truncate">{client.name}</span>
        {client.company && <span className="truncate">· {client.company}</span>}
      </nav>

      {children}
    </>
  )
}
