import { createClient } from '@/lib/supabase/server'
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
      <h1 className="font-display mb-1 text-2xl font-semibold">Knowledge Vault</h1>
      <p className="text-muted-foreground mb-6 text-sm">
        Everything this client knows and believes, in their own words. Posts are written from these
        items, and each post links back to the ones it used.
      </p>

      <Vault clientId={clientId} items={(items ?? []) as PovItem[]} />
    </div>
  )
}
