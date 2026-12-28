'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Check, Sparkles } from 'lucide-react'
import {
  chooseDraftAction,
  getHookOptions,
  pickHook,
  savePostContent,
  transitionPostStatus,
} from './actions'
import { ErrorPanel } from '@/components/error-panel'
import { CopyLink } from '@/components/copy-link'
import { SectionCard } from '@/components/section-card'
import { StatusPill } from '@/components/status-pill'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'

export type DraftOption = {
  id: string
  content: string
  chosen: boolean
  /** Null until a draft is chosen - the server withholds it on purpose. */
  provider: string | null
  model: string | null
}

export type SourceItem = {
  id: string
  content: string
  category: string | null
  quote: string | null
}

const MIN_WORDS = 80
const MAX_WORDS = 350

// Same count as lib/posts/write.ts, repeated here because that module is
// server-only and this screen needs the number as the operator types.
const countWords = (s: string) => s.trim().split(/\s+/).filter(Boolean).length

/**
 * One post, in its two states.
 *
 * Before a draft is chosen this is the comparison: two drafts side by
 * side (stacked on a phone, labelled A and B rather than left and right,
 * because left stops meaning anything once they stack), unlabelled by
 * provider so the operator judges the writing. The provider names are
 * not hidden with CSS - the server does not send them until a choice is
 * recorded, so there is nothing in the page to peek at.
 *
 * After the choice the same screen is the editor: the chosen text,
 * editable; opening-line options to pick from; and operator status controls.
 * In both states, the pillar and the vault items the post was written
 * from, quotes included, so every claim stays traceable.
 */
export function PostEditor({
  clientId,
  post,
  reviewUrl,
  drafts,
  pillar,
  sources,
}: {
  clientId: string
  post: { id: string; content: string; hook: string | null; status: string }
  reviewUrl: string | null
  drafts: DraftOption[]
  pillar: { name: string; r3Objective: string | null } | null
  sources: SourceItem[]
}) {
  const chosen = drafts.find((d) => d.chosen)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <StatusPill status={post.status} />
        {pillar && (
          <p className="text-muted-foreground text-sm">
            Pillar: {pillar.name}
            {pillar.r3Objective && ` · ${pillar.r3Objective}`}
          </p>
        )}
      </div>

      <StatusControls clientId={clientId} post={post} reviewUrl={reviewUrl} />

      {chosen ? (
        <Editor clientId={clientId} post={post} drafts={drafts} />
      ) : (
        <Comparison clientId={clientId} postId={post.id} drafts={drafts} />
      )}

      <SectionCard
        title="Written from"
        description="The vault items this post was built on. If a claim in the post is not in here, it did not come from the client."
      >
        {sources.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            No vault items are recorded for this post.
          </p>
        ) : (
          <ul className="divide-border divide-y">
            {sources.map((item) => (
              <li key={item.id} className="py-3">
                <p className="text-sm">{item.content}</p>
                {item.quote && (
                  <p className="text-muted-foreground mt-1 text-sm italic">
                    &ldquo;{item.quote}&rdquo;
                  </p>
                )}
                {item.category && (
                  <p className="text-muted-foreground mt-1 font-mono text-xs tracking-[0.1em] uppercase">
                    {item.category}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </div>
  )
}

function StatusControls({
  clientId,
  post,
  reviewUrl,
}: {
  clientId: string
  post: { id: string; status: string }
  reviewUrl: string | null
}) {
  const router = useRouter()
  const [pendingStatus, setPendingStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [generatedUrl, setGeneratedUrl] = useState<string | null>(null)
  const [, startTransition] = useTransition()

  const reviewLink = generatedUrl ?? reviewUrl
  const target = post.status === 'draft' ? 'qa' : post.status === 'qa' ? 'review' : 'draft'
  const label =
    target === 'qa' ? 'Send to QA' : target === 'review' ? 'Send for review' : 'Back to draft'

  function transition() {
    setPendingStatus(target)
    setError(null)
    startTransition(async () => {
      const result = await transitionPostStatus(clientId, post.id, post.status, target)
      setPendingStatus(null)
      if (result.error) {
        setError(result.error)
        return
      }
      setGeneratedUrl(result.reviewUrl ?? null)
      router.refresh()
    })
  }

  if (!['draft', 'qa', 'review'].includes(post.status)) return null

  return (
    <div className="space-y-3">
      <Button
        type="button"
        variant={target === 'draft' ? 'outline' : 'default'}
        onClick={transition}
        disabled={pendingStatus !== null}
      >
        {pendingStatus ? 'Updating…' : label}
      </Button>
      {reviewLink && post.status === 'review' && (
        <div className="space-y-1">
          <p className="text-muted-foreground text-sm">
            Review link · valid for 30 days after sending
          </p>
          <CopyLink value={reviewLink} />
        </div>
      )}
      {error && <ErrorPanel title="Status was not changed">{error}</ErrorPanel>}
    </div>
  )
}

function WordCount({ words }: { words: number }) {
  const inBand = words >= MIN_WORDS && words <= MAX_WORDS
  return (
    <p className="text-muted-foreground text-sm">
      {words} words · target {MIN_WORDS}–{MAX_WORDS}
      {!inBand && <span className="text-destructive"> · outside the band</span>}
    </p>
  )
}

function Comparison({
  clientId,
  postId,
  drafts,
}: {
  clientId: string
  postId: string
  drafts: DraftOption[]
}) {
  const router = useRouter()
  const [choosingId, setChoosingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [, startTransition] = useTransition()

  function choose(draftId: string) {
    setChoosingId(draftId)
    setError(null)
    startTransition(async () => {
      const result = await chooseDraftAction(clientId, postId, draftId)
      setChoosingId(null)
      if (result.error) setError(result.error)
      else router.refresh()
    })
  }

  return (
    <div className="space-y-4">
      <p className="text-muted-foreground text-sm">
        Two drafts of the same post. Neither is labelled - pick the writing, and who wrote which is
        revealed after.
      </p>
      <div className="grid gap-6 md:grid-cols-2">
        {drafts.map((draft, index) => (
          <SectionCard
            key={draft.id}
            title={`Draft ${index === 0 ? 'A' : 'B'}`}
            action={<WordCount words={countWords(draft.content)} />}
          >
            <p className="text-sm whitespace-pre-wrap">{draft.content}</p>
            <div className="mt-5">
              <Button onClick={() => choose(draft.id)} disabled={choosingId !== null}>
                <Check size={16} strokeWidth={1.75} />
                {choosingId === draft.id ? 'Choosing…' : 'Choose this draft'}
              </Button>
            </div>
          </SectionCard>
        ))}
      </div>
      {error && <ErrorPanel title="That draft was not chosen">{error}</ErrorPanel>}
    </div>
  )
}

function Editor({
  clientId,
  post,
  drafts,
}: {
  clientId: string
  post: { id: string; content: string; hook: string | null; status: string }
  drafts: DraftOption[]
}) {
  const router = useRouter()
  const [content, setContent] = useState(post.content)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [hookOptions, setHookOptions] = useState<string[] | null>(null)
  const [generatingHooks, setGeneratingHooks] = useState(false)
  const [pickingHook, setPickingHook] = useState<string | null>(null)
  const [, startTransition] = useTransition()

  const editable = post.status === 'draft'
  const dirty = content.trim() !== post.content.trim()

  function save() {
    setSaving(true)
    setSaved(false)
    setError(null)
    startTransition(async () => {
      const result = await savePostContent(clientId, post.id, content)
      setSaving(false)
      if (result.error) setError(result.error)
      else {
        setSaved(true)
        router.refresh()
      }
    })
  }

  function generate() {
    setGeneratingHooks(true)
    setError(null)
    startTransition(async () => {
      const result = await getHookOptions(post.id)
      setGeneratingHooks(false)
      if (result.error) setError(result.error)
      else setHookOptions(result.hooks ?? [])
    })
  }

  function pick(hook: string) {
    setPickingHook(hook)
    setError(null)
    startTransition(async () => {
      const result = await pickHook(clientId, post.id, hook)
      setPickingHook(null)
      if (result.error) setError(result.error)
      else {
        setHookOptions(null)
        router.refresh()
      }
    })
  }

  return (
    <div className="space-y-6">
      <SectionCard
        title="Post"
        description={
          editable
            ? 'Edit freely. The draft that was not chosen stays on record either way.'
            : `This post is ${post.status}, so it is read-only here.`
        }
        action={<WordCount words={countWords(content)} />}
      >
        <Textarea
          value={content}
          onChange={(e) => {
            setContent(e.target.value)
            setSaved(false)
          }}
          rows={14}
          disabled={!editable}
          aria-label="Post content"
        />
        {editable && (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button onClick={save} disabled={!dirty || saving}>
              {saving ? 'Saving…' : 'Save changes'}
            </Button>
            {saved && !dirty && <p className="text-muted-foreground text-sm">Saved.</p>}
          </div>
        )}
        <p className="text-muted-foreground mt-4 text-sm">
          {drafts
            .map(
              (draft, index) =>
                `Draft ${index === 0 ? 'A' : 'B'} was written by ${draft.provider ?? 'unknown'}${
                  draft.model ? ` (${draft.model})` : ''
                }${draft.chosen ? ' · chosen' : ''}`
            )
            .join('. ')}
          .
        </p>
      </SectionCard>

      <SectionCard
        title="Opening line"
        description="The first line carries the post. Generate options, pick one - generating saves nothing until you pick."
      >
        {post.hook && (
          <p className="border-brand-line bg-brand-soft text-brand rounded-xl border px-4 py-3 text-sm">
            {post.hook}
          </p>
        )}

        {generatingHooks ? (
          <div className="mt-4 space-y-2" aria-hidden>
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-5/6" />
            <Skeleton className="h-9 w-4/6" />
          </div>
        ) : hookOptions ? (
          <ul className="mt-4 space-y-2">
            {hookOptions.map((hook) => (
              <li key={hook}>
                <button
                  type="button"
                  onClick={() => pick(hook)}
                  disabled={pickingHook !== null}
                  className="border-border hover:bg-muted w-full rounded-xl border px-4 py-3 text-left text-sm transition-colors disabled:opacity-50"
                >
                  {pickingHook === hook ? 'Saving…' : hook}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-4">
            <Button variant="outline" onClick={generate} disabled={!editable}>
              <Sparkles size={16} strokeWidth={1.75} />
              {post.hook ? 'Generate new options' : 'Generate opening lines'}
            </Button>
          </div>
        )}
      </SectionCard>

      {error && <ErrorPanel title="That did not work">{error}</ErrorPanel>}
    </div>
  )
}
