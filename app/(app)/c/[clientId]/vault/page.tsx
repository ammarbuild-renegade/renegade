import { createClient } from '@/lib/supabase/server'
import { PageHeader } from '@/components/page-header'
import { Vault, type PovItem } from './vault'

export default async function VaultPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params
  const supabase = await createClient()

  const { data: items } = await supabase
    .from('pov_items')
    .select('id, content, category, quote, created_at')
    .eq('client_id', clientId)
    .order('created_at', { ascending: false })

  return (
    <div className="max-w-3xl">
      <PageHeader
        eyebrow="Brand brain"
        title="Knowledge Vault"
        description="Everything this client knows and believes, in their own words. Posts are written from these items, and each post links back to the ones it used."
      />

      <Vault clientId={clientId} items={(items ?? []) as PovItem[]} />
    </div>
  )
}
