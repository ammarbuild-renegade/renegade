import { createClient } from '@/lib/supabase/server'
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
      <h1 className="font-display mb-1 text-2xl font-semibold">R3 Strategy Engine</h1>
      <p className="text-muted-foreground mb-6 text-sm">
        Three to five subjects, each one aimed at Reach, Resonance or Revenue, and each one quoting
        a real line that justifies it. The objective is chosen here, before anything is written.
      </p>

      <PillarsList
        clientId={clientId}
        pillars={(pillars ?? []) as Pillar[]}
        canGenerate={Boolean(blueprint) || (povCount ?? 0) > 0}
      />
    </div>
  )
}
