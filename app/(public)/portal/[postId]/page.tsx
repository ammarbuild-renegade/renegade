import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { PageHeader } from '@/components/page-header'
import { ReviewPost } from '@/components/review-post'
import { approveInPortal, editHookInPortal, leaveFeedbackInPortal } from '../actions'

/**
 * The in-app review screen. Phase 5, section 7.
 *
 * Renders components/review-post.tsx - the same component the token page
 * renders, with the same three actions. The only difference between the two
 * paths is how the caller is identified, which is the actions' problem and not
 * this screen's, so a client who is logged in and also holds a token sees the
 * same thing either way. That is what section 7 asks for, and it is why the
 * component takes its callbacks as props.
 *
 * No status filter. If the policy will not return the row this is a 404, and a
 * client following a link to a post that has gone back to draft is told the
 * same thing as one who guessed an id.
 */
export default async function PortalPostPage({ params }: { params: Promise<{ postId: string }> }) {
  const { postId } = await params
  const supabase = await createClient()

  const { data: claims } = await supabase.auth.getClaims()
  const userId = claims?.claims?.sub
  if (!userId) redirect('/client-login')

  const { data: membership } = await supabase
    .from('client_users')
    .select('client_id, client:clients(name)')
    .eq('id', userId)
    .maybeSingle()

  if (!membership) notFound()

  const { data: post } = await supabase
    .from('posts')
    .select('id, content, hook, status')
    .eq('id', postId)
    .eq('client_id', membership.client_id)
    .maybeSingle()

  if (!post) notFound()

  const client = Array.isArray(membership.client) ? membership.client[0] : membership.client

  return (
    <main className="mx-auto w-full max-w-2xl px-6 py-12">
      <Link href="/portal" className="text-muted-foreground text-sm underline underline-offset-4">
        ← All posts
      </Link>

      <div className="mt-6">
        <PageHeader
          eyebrow="Review"
          title={post.status === 'review' ? 'Review your post' : 'Your post'}
          description={
            post.status === 'review'
              ? 'Read it as your audience will. Adjust the opening line if you would say it differently, leave feedback, or approve it as it stands.'
              : 'You have approved this one. It is here for your records.'
          }
        />
      </div>

      <ReviewPost
        post={{
          id: post.id,
          content: post.content ?? '',
          hook: post.hook,
          status: post.status,
          clientName: client?.name ?? null,
        }}
        onEditHook={async (hook) => {
          'use server'
          return editHookInPortal(post.id, hook)
        }}
        onLeaveFeedback={async (body) => {
          'use server'
          return leaveFeedbackInPortal(post.id, body)
        }}
        onApprove={async () => {
          'use server'
          return approveInPortal(post.id)
        }}
      />
    </main>
  )
}
