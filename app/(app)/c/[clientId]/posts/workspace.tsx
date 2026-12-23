'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { Button } from '@/components/ui/button'
import { ErrorPanel } from '@/components/error-panel'
import { SectionCard } from '@/components/section-card'
import { StatusPill } from '@/components/status-pill'
import { Skeleton } from '@/components/ui/skeleton'
import { suggestPosts, regeneratePost, type BatchSummary } from './actions'
import { summariseFailures } from '@/lib/posts/provider-error'
import { savePostContent } from './[postId]/actions'

export type WorkspacePost = {
  id: string
  content: string
  status: string
  editedAt: string | null
  pillarName: string | null
  r3Objective: string | null
}

/**
 * One card per draft, and the button that makes more of them.
 *
 * The drafts used to live only in the component state of the screen that
 * generated them, so opening one lost the rest. They are rows in a table and
 * this reads them from it, which is why they now survive being looked at.
 */
export function Workspace({ clientId, posts }: { clientId: string; posts: WorkspacePost[] }) {
  const router = useRouter()
  const [suggesting, startSuggesting] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [lastRun, setLastRun] = useState<BatchSummary[] | null>(null)

  function suggest() {
    setError(null)
    startSuggesting(async () => {
      const result = await suggestPosts(clientId)
      if (result.error) {
        setError(result.error)
        return
      }
      setLastRun(result.results ?? null)
      // The cards come from the server, so the new posts arrive with this.
      router.refresh()
    })
  }

  return (
    <div className="space-y-6">
      {error && (
        <ErrorPanel title="No posts were written">
          {error}
          <span className="text-muted-foreground mt-2 block text-sm">
            Nothing was saved — a failed generation leaves no partial post behind.
          </span>
        </ErrorPanel>
      )}

      <SectionCard
        title="Write from the interview"
        description="Reads what this client said, picks the arguments worth making, and writes one post for each."
      >
        {suggesting ? (
          <div className="space-y-4">
            <p className="text-muted-foreground text-sm">
              Reading the interviews, choosing the arguments, then writing each one. About a minute.
            </p>
            {[0, 1, 2].map((i) => (
              <div key={i} className="space-y-2">
                <Skeleton className="h-3 w-32" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-3 w-4/6" />
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={suggest}>{posts.length > 0 ? 'Suggest more' : 'Suggest posts'}</Button>
            <Link
              href={`/c/${clientId}/posts/new`}
              className="text-muted-foreground text-sm underline underline-offset-4"
            >
              Or choose the pillar and material yourself
            </Link>
          </div>
        )}

        {lastRun && <RunNotes results={lastRun} />}
      </SectionCard>

      {posts.length === 0 && !suggesting && (
        <p className="text-muted-foreground text-sm">
          No posts yet. Suggest a few, or write one yourself.
        </p>
      )}

      {posts.map((post) => (
        <PostCard key={post.id} clientId={clientId} post={post} />
      ))}
    </div>
  )
}

/**
 * A draft, readable without opening it.
 *
 * Editing writes through `savePostContent`, the same action the detail screen
 * uses, rather than a second one of its own - including its rule that a post
 * past `draft` can no longer be edited here. Two actions writing one field
 * drift, and the drift shows up as an edit that silently does not save.
 */
/** What went wrong in the last run, said once per kind rather than once per post. */
function RunNotes({ results }: { results: BatchSummary[] }) {
  const errors = results.filter((r) => r.error).map((r) => r.error as string)
  const partial = summariseFailures(results.flatMap((r) => r.failed))

  if (errors.length === 0 && partial.length === 0) return null

  return (
    <ul className="text-muted-foreground mt-4 space-y-1 text-sm">
      {errors.map((e, i) => (
        <li key={`e${i}`}>One idea could not be written — {e}</li>
      ))}
      {partial.map((p) => (
        <li key={p}>Only one model drafted — {p}</li>
      ))}
    </ul>
  )
}

function PostCard({ clientId, post }: { clientId: string; post: WorkspacePost }) {
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(post.content)
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)

  const isDraft = post.status === 'draft'
  const words = post.content.trim().split(/\s+/).filter(Boolean).length

  function save() {
    setError(null)
    start(async () => {
      const result = await savePostContent(clientId, post.id, draft)
      if (result?.error) {
        setError(result.error)
        return
      }
      setEditing(false)
      router.refresh()
    })
  }

  function regenerate() {
    setError(null)
    start(async () => {
      const result = await regeneratePost(clientId, post.id)
      if (result.error) {
        setError(result.error)
        return
      }
      router.refresh()
    })
  }

  return (
    <SectionCard
      title={post.pillarName ?? 'No pillar'}
      description={post.r3Objective ? `${post.r3Objective} · ${words} words` : `${words} words`}
      action={<StatusPill status={post.status} />}
    >
      {error && <ErrorPanel title="That did not work">{error}</ErrorPanel>}

      {editing ? (
        <div className="space-y-3">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            disabled={pending}
            aria-label="Post content"
            rows={14}
            className="border-border bg-background w-full rounded-lg border px-3 py-2 text-sm"
          />
          <div className="flex flex-wrap gap-3">
            <Button onClick={save} disabled={pending || draft.trim() === ''}>
              Save
            </Button>
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => {
                setDraft(post.content)
                setEditing(false)
                setError(null)
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <>
          <p className="text-sm whitespace-pre-wrap">{post.content}</p>

          {pending ? (
            <div className="mt-4 space-y-2">
              <Skeleton className="h-3 w-40" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-5/6" />
            </div>
          ) : (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Link
                href={`/c/${clientId}/posts/${post.id}`}
                className="text-sm underline underline-offset-4"
              >
                Open
              </Link>
              {isDraft && (
                <>
                  <Button variant="outline" onClick={() => setEditing(true)}>
                    Edit here
                  </Button>
                  <Button variant="outline" onClick={regenerate}>
                    Write it again
                  </Button>
                </>
              )}
              {post.editedAt && <span className="text-muted-foreground text-xs">Edited</span>}
            </div>
          )}
        </>
      )}
    </SectionCard>
  )
}
