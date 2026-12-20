import Link from 'next/link'
import { PenLine } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { PageHeader } from '@/components/page-header'
import { EmptyState } from '@/components/empty-state'
import { Workspace, type WorkspacePost } from './workspace'

/**
 * The post workspace. Feature 11.
 *
 * Everything to do with the posts this client is having written: suggesting a
 * few from the interview, reading them, editing them, writing one again.
 *
 * `/posts` used to be the client's *uploaded* past posts, which meant the word
 * meant two things and neither screen listed the drafts the product exists to
 * produce - they were written, and then only reachable one at a time by their
 * id. The uploads are onboarding material and now live at `/material`.
 */

/** Both generations here run two providers and can take a minute. */
export const maxDuration = 120

export default async function PostsPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params
  const supabase = await createClient()

  const [{ data: posts }, { data: pillarCount }, { data: vaultCount }] = await Promise.all([
    supabase
      .from('posts')
      .select('id, content, status, created_at, edited_at, pillar:pillars(name, r3_objective)')
      .eq('client_id', clientId)
      .order('created_at', { ascending: false }),
    supabase.from('pillars').select('id').eq('client_id', clientId).limit(1),
    supabase.from('pov_items').select('id').eq('client_id', clientId).limit(1),
  ])

  const rows: WorkspacePost[] = (posts ?? []).map((p) => {
    // Supabase types an embedded one-to-one as an array when the relationship
    // is not declared unique. pillar_id is a plain foreign key, so it is one
    // row or none, and reading it as an array here keeps that honest rather
    // than casting it away.
    const pillar = Array.isArray(p.pillar) ? p.pillar[0] : p.pillar
    return {
      id: p.id as string,
      content: (p.content as string) ?? '',
      status: p.status as string,
      editedAt: p.edited_at as string | null,
      pillarName: pillar?.name ?? null,
      r3Objective: pillar?.r3_objective ?? null,
    }
  })

  const noVault = (vaultCount?.length ?? 0) === 0
  const canGenerate = (pillarCount?.length ?? 0) > 0 && (vaultCount?.length ?? 0) > 0

  return (
    <div className="space-y-6">
      <PageHeader
        title="Posts"
        description="Drafts written from this client's interviews. Suggest a few, read them, send the ones worth sending."
      />

      {!canGenerate ? (
        <EmptyState
          icon={PenLine}
          title="There is nothing to write from yet"
          action={
            <Link
              href={noVault ? `/c/${clientId}/interview` : `/c/${clientId}/pillars`}
              className="text-sm underline underline-offset-4"
            >
              {noVault ? 'Go to the interview' : 'Go to pillars'}
            </Link>
          }
        >
          {noVault
            ? 'Upload an interview first — the Knowledge Vault is what posts are written from.'
            : 'Generate this client’s content pillars first, so each post has something to aim at.'}
        </EmptyState>
      ) : (
        <Workspace clientId={clientId} posts={rows} />
      )}
    </div>
  )
}
