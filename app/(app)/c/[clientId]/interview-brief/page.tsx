import { createClient } from '@/lib/supabase/server'
import { InterviewBrief } from './brief'

export default async function InterviewBriefPage({
  params,
}: {
  params: Promise<{ clientId: string }>
}) {
  const { clientId } = await params
  const supabase = await createClient()

  const { data: client } = await supabase
    .from('clients')
    .select('name')
    .eq('id', clientId)
    .maybeSingle()

  return (
    <div className="max-w-3xl">
      <h1 className="font-display mb-1 text-2xl font-semibold">Interview prep brief</h1>
      <p className="text-muted-foreground mb-6 text-sm">
        For the call with {client?.name ?? 'this client'}. Not saved — generated fresh from whatever
        is current.
      </p>

      <InterviewBrief clientId={clientId} clientName={client?.name ?? 'this client'} />
    </div>
  )
}
