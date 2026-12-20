import { FileText } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { EmptyState } from '@/components/empty-state'
import { PageHeader } from '@/components/page-header'
import { Compose, type ComposePillar, type ComposeItem } from './compose'

/**
 * Two model calls run in parallel from this segment's action, and Vercel's
 * default function limit is well under what a pair of them can take. The post
 * cannot be written in two halves - rule 5 means nothing is saved until a
 * draft validates - so the time has to be allowed rather than worked around.
 */
export const maxDuration = 120

export default async function NewPostPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params
  const supabase = await createClient()

  const [{ data: pillars }, { data: items }, { data: card }] = await Promise.all([
    supabase
      .from('pillars')
      .select('id, name, r3_objective')
      .eq('client_id', clientId)
      .order('sort_order'),
    supabase
      .from('pov_items')
      .select('id, content, category, quote, created_at')
      .eq('client_id', clientId)
      .order('created_at', { ascending: false }),
    supabase.from('voice_cards').select('client_id').eq('client_id', clientId).maybeSingle(),
  ])

  return (
    <div className="max-w-3xl">
      <PageHeader
        eyebrow="Content"
        title="Write a post"
        description="Pick the pillar it serves and the things the client said that it is built from. Both models write a draft from the same input, and you choose between them."
      />

      {!card ? (
        <EmptyState icon={FileText} title="No Voice Card yet">
          A post is written to a voice, so the Voice Card comes first. Generate it on the Voice Card
          screen and come back.
        </EmptyState>
      ) : (pillars ?? []).length === 0 ? (
        <EmptyState icon={FileText} title="No pillars yet">
          Every post serves one pillar, and the pillar is what decides whether it is aiming at
          Reach, Resonance or Revenue. Generate them on the R3 Strategy Engine screen first.
        </EmptyState>
      ) : (items ?? []).length === 0 ? (
        <EmptyState icon={FileText} title="The Knowledge Vault is empty">
          Posts are written from what the client actually said, so there is nothing to write from
          yet. Upload an interview transcript on the Interview screen.
        </EmptyState>
      ) : (
        <Compose
          clientId={clientId}
          pillars={(pillars ?? []) as ComposePillar[]}
          items={(items ?? []) as ComposeItem[]}
        />
      )}
    </div>
  )
}
