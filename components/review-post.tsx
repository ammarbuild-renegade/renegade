'use client'

import { useState, useTransition } from 'react'
import { Check, MessageSquare, Pencil } from 'lucide-react'
import { ErrorPanel } from '@/components/error-panel'
import { SectionCard } from '@/components/section-card'
import { StatusPill } from '@/components/status-pill'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'

export type ReviewablePost = {
  id: string
  content: string
  hook: string | null
  status: string
  clientName: string | null
}

type ActionResult = { error?: string }

/**
 * The post as the client sees it, and the three things they may do.
 *
 * Shared by the token page (Phase 5 section 3) and the logged-in review
 * screen (section 7): the only difference between those callers is how
 * they are identified, which is the actions' problem, not this screen's.
 * The callbacks are passed in so the same component serves both.
 *
 * What is not here is the point. No pillar, no vault items, no drafts, no
 * voice score - that is the operator's provenance, and the reviewer gets
 * the post. And no regenerate control: a client who wants a different
 * post leaves feedback, and the operator decides.
 */
export function ReviewPost({
  post,
  onEditHook,
  onLeaveFeedback,
  onApprove,
}: {
  post: ReviewablePost
  onEditHook: (hook: string) => Promise<ActionResult>
  onLeaveFeedback: (body: string) => Promise<ActionResult>
  onApprove: () => Promise<ActionResult>
}) {
  const [hook, setHook] = useState(post.hook ?? '')
  const [feedback, setFeedback] = useState('')
  const [busy, setBusy] = useState<'hook' | 'feedback' | 'approve' | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [, startTransition] = useTransition()

  const open = post.status === 'review'
  const approved = post.status === 'approved'

  function run(
    kind: 'hook' | 'feedback' | 'approve',
    action: () => Promise<ActionResult>,
    done: string
  ) {
    setBusy(kind)
    setMessage(null)
    setError(null)
    startTransition(async () => {
      const result = await action()
      setBusy(null)
      if (result.error) setError(result.error)
      else setMessage(done)
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <StatusPill status={post.status} />
        {post.clientName && <p className="text-muted-foreground text-sm">For {post.clientName}</p>}
      </div>

      {approved && (
        <p className="border-brand-line bg-brand-soft text-brand rounded-xl border px-4 py-3 text-sm">
          You approved this post. Thank you - it is with your operator from here.
        </p>
      )}
      {!open && !approved && (
        <p className="border-border bg-muted text-muted-foreground rounded-xl border px-4 py-3 text-sm">
          This post is {post.status}, so it can no longer be changed here.
        </p>
      )}

      <SectionCard title="Your post">
        {post.hook && <p className="mb-4 text-base font-medium whitespace-pre-wrap">{post.hook}</p>}
        <p className="text-sm whitespace-pre-wrap">{post.content}</p>
      </SectionCard>

      {open && (
        <>
          <SectionCard
            title="Opening line"
            description="The first line carries the post. If you would say it differently, change it here - it is yours to adjust."
          >
            <div className="flex flex-wrap items-center gap-3">
              <Input
                value={hook}
                onChange={(e) => setHook(e.target.value)}
                maxLength={300}
                placeholder="Your opening line"
                aria-label="Opening line"
                className="min-w-0 flex-1"
              />
              <Button
                variant="outline"
                disabled={busy !== null || hook.trim() === (post.hook ?? '')}
                onClick={() => run('hook', () => onEditHook(hook), 'Opening line saved.')}
              >
                <Pencil size={16} strokeWidth={1.75} />
                {busy === 'hook' ? 'Saving…' : 'Save line'}
              </Button>
            </div>
          </SectionCard>

          <SectionCard
            title="Feedback"
            description="Anything you want changed, tell us here. Your operator reads every note and decides what happens next."
          >
            <Textarea
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              rows={4}
              maxLength={4000}
              placeholder="What should change?"
              aria-label="Feedback"
            />
            <div className="mt-4">
              <Button
                variant="outline"
                disabled={busy !== null || feedback.trim().length === 0}
                onClick={() =>
                  run(
                    'feedback',
                    async () => {
                      const result = await onLeaveFeedback(feedback)
                      if (!result.error) setFeedback('')
                      return result
                    },
                    'Feedback sent. Thank you.'
                  )
                }
              >
                <MessageSquare size={16} strokeWidth={1.75} />
                {busy === 'feedback' ? 'Sending…' : 'Send feedback'}
              </Button>
            </div>
          </SectionCard>

          <SectionCard
            title="Approve"
            description="Happy with it as it stands? Approve it and your operator takes it from there."
          >
            <Button
              disabled={busy !== null}
              onClick={() => run('approve', onApprove, 'Approved. Thank you.')}
            >
              <Check size={16} strokeWidth={1.75} />
              {busy === 'approve' ? 'Approving…' : 'Approve this post'}
            </Button>
          </SectionCard>
        </>
      )}

      {message && <p className="text-muted-foreground text-sm">{message}</p>}
      {error && <ErrorPanel title="That did not work">{error}</ErrorPanel>}
    </div>
  )
}
