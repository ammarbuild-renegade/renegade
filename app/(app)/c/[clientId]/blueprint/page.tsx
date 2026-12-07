import { createClient } from '@/lib/supabase/server'
import { PageHeader } from '@/components/page-header'
import { BlueprintEditor } from './editor'

export default async function BlueprintPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params
  const supabase = await createClient()

  const { data: blueprint } = await supabase
    .from('blueprints')
    .select('positioning, audience, point_of_view, generated_at, edited_at')
    .eq('client_id', clientId)
    .maybeSingle()

  return (
    <div className="max-w-3xl">
      <PageHeader
        eyebrow="Brand brain"
        title="Personal Brand Blueprint"
        description="What this client stands for. The Voice Card is how they sound; this is what they are arguing."
      />

      {/* Keyed on generated_at for the reason given in the Voice Card page. */}
      <BlueprintEditor
        key={blueprint?.generated_at ?? 'empty'}
        clientId={clientId}
        blueprint={
          blueprint
            ? {
                positioning: blueprint.positioning,
                audience: blueprint.audience,
                point_of_view: (blueprint.point_of_view as string[]) ?? [],
                generated_at: blueprint.generated_at,
                edited_at: blueprint.edited_at,
              }
            : null
        }
      />
    </div>
  )
}
