import { createAdminClient } from '@/lib/supabase/admin'
import { postByToken } from '@/lib/posts/review'
import { PageHeader } from '@/components/page-header'
import { ReviewPost } from '@/components/review-post'
import { SectionCard } from '@/components/section-card'
import { approveByToken, editHookByToken, leaveFeedbackByToken } from './actions'

/**
 * The review link. Phase 5, section 3.
 *
 * The only unauthenticated page in the product, and it is outside (app)
 * because there is no workspace here - one post, reached by one token.
 * The lookup is by token and nothing else: this page takes no clientId
 * and no postId, and must never grow either, because a parameter an
 * anonymous caller can change is a parameter that walks into someone
 * else's workspace.
 *
 * It reads through the service-role client because there is no session
 * for RLS to key on. That makes postByToken the authorising step - token,
 * expiry and status, all three, in lib/posts/review.ts - and this page
 * renders exactly the one post it returns, or nothing.
 */
export default async function ReviewPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const post = await postByToken(token, createAdminClient())

  if (!post) {
    return (
      <main className="mx-auto w-full max-w-2xl px-4 py-12">
        <PageHeader eyebrow="Review" title="This link has expired" />
        <SectionCard title="Ask for a new link">
          <p className="text-muted-foreground text-sm">
            Review links stop working after a while, and when a post is pulled back for changes.
            Nothing is wrong at your end - ask your operator to send a fresh link and this post will
            be waiting on it.
          </p>
        </SectionCard>
      </main>
    )
  }

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-12">
      <PageHeader
        eyebrow="Review"
        title="Review your post"
        description="Read it as your audience will. Adjust the opening line if you would say it differently, leave feedback, or approve it as it stands."
      />
      <ReviewPost
        post={post}
        onEditHook={async (hook) => {
          'use server'
          return editHookByToken(token, post.id, hook)
        }}
        onLeaveFeedback={async (body) => {
          'use server'
          return leaveFeedbackByToken(token, post.id, body)
        }}
        onApprove={async () => {
          'use server'
          return approveByToken(token, post.id)
        }}
      />
    </main>
  )
}
