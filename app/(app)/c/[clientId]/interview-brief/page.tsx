import { createClient } from '@/lib/supabase/server'
import { PageHeader } from '@/components/page-header'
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
      <PageHeader
        eyebrow="Interview"
        title="Interview prep brief"
        description={`For the call with ${client?.name ?? 'this client'}. Not saved — generated fresh from whatever is current.`}
      />

      <InterviewBrief clientId={clientId} clientName={client?.name ?? 'this client'} />
    </div>
  )
}
