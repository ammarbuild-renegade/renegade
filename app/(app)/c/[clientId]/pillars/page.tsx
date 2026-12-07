import { createClient } from '@/lib/supabase/server'
import { PageHeader } from '@/components/page-header'
import { PillarsList, type Pillar } from './pillars-list'

export default async function PillarsPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params
  const supabase = await createClient()

  const [{ data: pillars }, { data: blueprint }, { count: povCount }] = await Promise.all([
    supabase
      .from('pillars')
      .select('id, name, description, r3_objective, evidence')
      .eq('client_id', clientId)
      .order('sort_order'),
    supabase.from('blueprints').select('client_id').eq('client_id', clientId).maybeSingle(),
    supabase
      .from('pov_items')
      .select('id', { count: 'exact', head: true })
      .eq('client_id', clientId),
  ])

  return (
    <div className="max-w-3xl">
      <PageHeader
        eyebrow="Strategy"
        title="R3 Strategy Engine"
        description="Three to five subjects, each one aimed at Reach, Resonance or Revenue, and each one quoting a real line that justifies it. The objective is chosen here, before anything is written."
      />

      <PillarsList
        clientId={clientId}
        pillars={(pillars ?? []) as Pillar[]}
        canGenerate={Boolean(blueprint) || (povCount ?? 0) > 0}
      />
    </div>
  )
}
