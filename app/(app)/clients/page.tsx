import Link from 'next/link'
import { ChevronRight, Plus, Users } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/empty-state'
import { ErrorPanel } from '@/components/error-panel'
import { PageHeader } from '@/components/page-header'
import { StatusPill } from '@/components/status-pill'

export default async function ClientsPage() {
  const supabase = await createClient()

  const { data: clients, error } = await supabase
    .from('clients')
    .select('id, name, company, status, created_at')
    .order('created_at', { ascending: false })

  if (error) {
    return <ErrorPanel title="Could not load clients">{error.message}</ErrorPanel>
  }

  const addClient = (
    <Button asChild>
      <Link href="/clients/new">
        <Plus size={16} strokeWidth={2} />
        Add client
      </Link>
    </Button>
  )

  return (
    <>
      <PageHeader
        eyebrow="Workspace"
        title="Clients"
        description="Every founder whose LinkedIn presence you run. Open one to reach their voice card, blueprint, pillars and posts."
        action={clients && clients.length > 0 ? addClient : undefined}
      />

      {!clients || clients.length === 0 ? (
        <EmptyState icon={Users} title="No clients yet" action={addClient}>
          A client is a founder whose LinkedIn presence you manage. Everything else in Renegade
          hangs off one.
        </EmptyState>
      ) : (
        <ul className="border-border bg-card divide-border divide-y overflow-hidden rounded-xl border">
          {clients.map((c) => (
            <li key={c.id}>
              <Link
                href={`/c/${c.id}`}
                className="hover:bg-muted/60 group flex items-center gap-4 px-4 py-3.5 transition-colors"
              >
                {/* The initial, not an avatar upload. A client list is scanned
                    by shape before it is read, and the operator knows these
                    people by name. */}
                <span className="bg-brand-soft text-brand font-display flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm font-semibold">
                  {c.name.slice(0, 1).toUpperCase()}
                </span>

                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{c.name}</span>
                  <span className="text-muted-foreground block truncate text-sm">
                    {c.company ?? 'No company'}
                  </span>
                </span>

                {/* Only when it is not the default. Every row reading
                    ACTIVE says nothing and costs four pills' worth of
                    attention; a row reading PAUSED is the one worth seeing. */}
                {c.status && c.status !== 'active' ? <StatusPill status={c.status} /> : null}

                <ChevronRight
                  size={16}
                  strokeWidth={1.75}
                  className="text-muted-foreground/60 group-hover:text-foreground shrink-0 transition-colors"
                />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
