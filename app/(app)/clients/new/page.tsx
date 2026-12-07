'use client'

import { useActionState } from 'react'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { createClientAction } from './actions'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export default function NewClientPage() {
  const [state, formAction, pending] = useActionState(createClientAction, {
    error: '',
  })

  return (
    // No padding here - the (app) layout already supplies it. Adding more
    // would set this page at a different inset from the client list.
    <main className="w-full max-w-2xl">
      <Link
        href="/clients"
        className="text-muted-foreground hover:text-foreground mb-4 inline-flex items-center gap-1.5 text-sm transition-colors"
      >
        <ArrowLeft size={14} strokeWidth={1.75} />
        Back to clients
      </Link>

      <PageHeader
        eyebrow="Workspace"
        title="Add a client"
        description="Add a founder whose LinkedIn presence you manage."
      />

      <form action={formAction} className="border-border bg-card space-y-6 rounded-xl border p-5">
        <div className="space-y-2">
          <Label htmlFor="name">Client name</Label>
          <Input id="name" name="name" placeholder="e.g. Jordan Reyes" required maxLength={120} />
        </div>

        <div className="space-y-2">
          <Label htmlFor="company">
            Company name <span className="text-muted-foreground">(optional)</span>
          </Label>
          <Input id="company" name="company" placeholder="e.g. Northbound Studio" maxLength={120} />
        </div>

        {state?.error && <p className="text-destructive text-sm">{state.error}</p>}

        <div className="flex items-center gap-3">
          <Button type="submit" disabled={pending}>
            {pending ? 'Creating...' : 'Create client'}
          </Button>

          <Button asChild variant="outline">
            <Link href="/clients">Cancel</Link>
          </Button>
        </div>
      </form>
    </main>
  )
}
