import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { ErrorPanel } from '@/components/error-panel'
import { PageHeader } from '@/components/page-header'
import { PostEditor, type DraftOption, type SourceItem } from './post-editor'

export default async function PostPage({
  params,
}: {
  params: Promise<{ clientId: string; postId: string }>
}) {
  const { clientId, postId } = await params
  const supabase = await createClient()

  const { data: post } = await supabase
    .from('posts')
    .select('id, content, hook, status, pillar_id, review_token')
    .eq('id', postId)
    .eq('client_id', clientId)
    .maybeSingle()

  if (!post) {
    return (
      <div className="max-w-3xl">
        <PageHeader eyebrow="Content" title="Post" />
        <ErrorPanel title="That post could not be found">
          It may belong to a different client, or it was deleted. Go back to{' '}
          <Link href={`/c/${clientId}`} className="underline underline-offset-4">
            the client overview
          </Link>
          .
        </ErrorPanel>
      </div>
    )
  }

  const [{ data: draftRows }, { data: sourceRows }, { data: pillar }] = await Promise.all([
    supabase
      .from('post_drafts')
      .select('id, provider, model, content, chosen')
      .eq('post_id', postId)
      .eq('client_id', clientId)
      .order('created_at'),
    supabase
      .from('post_sources')
      .select('pov_items(id, content, category, quote)')
      .eq('post_id', postId)
      .eq('client_id', clientId),
    post.pillar_id
      ? supabase.from('pillars').select('name, r3_objective').eq('id', post.pillar_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ])

  const choiceMade = (draftRows ?? []).some((d) => d.chosen)

  // Unlabelled means unlabelled: until a choice is recorded, provider and
  // model do not leave the server. Hiding them in the UI would still put
  // them in the page for anyone who looks, and the whole point of the
  // blind comparison is that nobody can.
  const drafts: DraftOption[] = (draftRows ?? []).map((d) => ({
    id: d.id,
    content: d.content,
    chosen: d.chosen,
    provider: choiceMade ? d.provider : null,
    model: choiceMade ? d.model : null,
  }))

  const sources: SourceItem[] = (sourceRows ?? [])
    .map((row) => row.pov_items as unknown as SourceItem | null)
    .filter((item): item is SourceItem => item !== null)

  return (
    <div className="max-w-5xl">
      <PageHeader
        eyebrow="Content"
        title="Post"
        description={
          choiceMade
            ? 'The chosen draft, ready to edit and move through review.'
            : 'Two drafts, no labels. Choose the better writing.'
        }
      />
      <PostEditor
        clientId={clientId}
        post={{ id: post.id, content: post.content, hook: post.hook, status: post.status }}
        reviewUrl={
          post.status === 'review' && post.review_token
            ? `${(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/$/, '')}/review/${post.review_token}`
            : null
        }
        drafts={drafts}
        pillar={pillar ? { name: pillar.name, r3Objective: pillar.r3_objective } : null}
        sources={sources}
      />
    </div>
  )
}
