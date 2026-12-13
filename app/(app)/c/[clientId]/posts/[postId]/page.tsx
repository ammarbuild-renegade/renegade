'use client'

import { use, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Check, FileText, Quote, Eye, EyeOff } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

type Draft = {
  id: 'A' | 'B'
  content: string
  provider: string
  model: string
}

const drafts: Draft[] = [
  {
    id: 'A',
    provider: 'OpenAI',
    model: 'GPT model',
    content: `Building a business is not just about having a great idea. It is about understanding the people you serve and consistently delivering value.

When I started focusing on our customers' actual problems, I realised that growth came from listening more carefully, asking better questions, and being willing to improve.

One lesson I have learned is that sustainable progress does not happen overnight. It comes from small decisions, consistent effort, and a clear understanding of why you started.

For founders, my advice is simple: stay close to your customers. Their challenges can teach you more than any business trend.

Keep learning, keep adapting, and build something that genuinely makes a difference.`,
  },
  {
    id: 'B',
    provider: 'Anthropic',
    model: 'Claude model',
    content: `A business grows when it stops guessing what customers need and starts listening to what they actually say.

That shift changed how I think about building products and serving people. Instead of chasing every new trend, I began paying more attention to the problems our customers were trying to solve.

It sounds simple, but listening takes discipline. You have to ask questions, accept feedback, and sometimes change a decision you were convinced was right.

I believe founders should spend less time trying to look successful and more time understanding the people they are building for.

Real progress comes from doing the basics well, learning from mistakes, and staying consistent.`,
  },
]

const wordCount = (content: string) => content.trim().split(/\s+/).filter(Boolean).length

export default function DraftComparisonPage({
  params,
}: {
  params: Promise<{ clientId: string; postId: string }>
}) {
  const { clientId } = use(params)
  const [selectedDraft, setSelectedDraft] = useState<'A' | 'B' | null>(null)

  return (
    <div className="space-y-8 pb-10">
      {/* Header */}
      <div className="space-y-3">
        <Link
          href={`/c/${clientId}/content-studio`}
          className="text-muted-foreground hover:text-foreground inline-flex items-center gap-2 text-sm transition"
        >
          <ArrowLeft className="size-4" />
          Back to Content Studio
        </Link>

        <div>
          <p className="text-muted-foreground text-sm">Content Studio / Drafts</p>
          <h1 className="font-heading mt-1 text-2xl font-semibold tracking-tight">
            Compare drafts
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Review both versions and choose the draft that best represents the founder&apos;s voice.
          </p>
        </div>
      </div>

      {/* Selection guidance */}
      <div className="border-border bg-muted/30 flex items-start gap-3 rounded-lg border p-4">
        <EyeOff className="text-muted-foreground mt-0.5 size-4 shrink-0" />
        <div>
          <p className="text-sm font-medium">Blind comparison</p>
          <p className="text-muted-foreground mt-1 text-sm leading-5">
            Provider identities are hidden while you compare the writing. Choose based on quality,
            accuracy, and the founder&apos;s voice.
          </p>
        </div>
      </div>

      {/* Draft cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {drafts.map((draft) => {
          const count = wordCount(draft.content)
          const withinRange = count >= 80 && count <= 350
          const isSelected = selectedDraft === draft.id

          return (
            <Card key={draft.id} className={isSelected ? 'border-primary' : ''}>
              <CardHeader>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-base">Draft {draft.id}</CardTitle>
                    <CardDescription className="mt-1">Version {draft.id}</CardDescription>
                  </div>

                  {isSelected && (
                    <span className="bg-muted inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium">
                      <Check className="size-3.5" />
                      Selected
                    </span>
                  )}
                </div>
              </CardHeader>

              <CardContent className="space-y-5">
                <div className="text-foreground min-h-64 text-sm leading-7 whitespace-pre-wrap">
                  {draft.content}
                </div>

                <div className="border-border flex items-center justify-between border-t pt-4">
                  <div>
                    <p className="text-sm font-medium tabular-nums">{count} words</p>
                    <p className="text-muted-foreground text-xs">Required: 80–350 words</p>
                  </div>

                  <span
                    className={`text-xs font-medium ${
                      withinRange ? 'text-foreground' : 'text-destructive'
                    }`}
                  >
                    {withinRange ? 'Within range' : 'Outside range'}
                  </span>
                </div>

                <Button
                  type="button"
                  variant={isSelected ? 'secondary' : 'default'}
                  className="w-full"
                  onClick={() => setSelectedDraft(draft.id)}
                >
                  {isSelected ? (
                    <>
                      <Check />
                      Selected
                    </>
                  ) : (
                    `Choose Draft ${draft.id}`
                  )}
                </Button>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Provider reveal */}
      {selectedDraft && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Eye className="text-muted-foreground size-4" />
              <CardTitle className="text-base">Provider information revealed</CardTitle>
            </div>
            <CardDescription>
              Your selection has been recorded in this local preview. Provider identities are now
              visible.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-3">
            {drafts.map((draft) => (
              <div
                key={draft.id}
                className="border-border flex items-center justify-between rounded-lg border p-3"
              >
                <div>
                  <p className="text-sm font-medium">Draft {draft.id}</p>
                  <p className="text-muted-foreground text-xs">
                    {draft.provider} · {draft.model}
                  </p>
                </div>

                {selectedDraft === draft.id && (
                  <span className="text-xs font-medium">Your selection</span>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Source traceability */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Content sources</CardTitle>
          <CardDescription>The information used to prepare these drafts.</CardDescription>
        </CardHeader>

        <CardContent className="space-y-5">
          <div>
            <p className="text-muted-foreground mb-2 text-xs font-medium tracking-wide uppercase">
              Content pillar
            </p>
            <div className="border-border flex items-center gap-3 rounded-lg border p-3">
              <FileText className="text-muted-foreground size-4" />
              <div>
                <p className="text-sm font-medium">Founder lessons and experiences</p>
                <p className="text-muted-foreground text-xs">Sample pillar · Preview data</p>
              </div>
            </div>
          </div>

          <div>
            <p className="text-muted-foreground mb-2 text-xs font-medium tracking-wide uppercase">
              Knowledge Vault references
            </p>

            <div className="space-y-3">
              <div className="border-border rounded-lg border p-4">
                <div className="mb-2 flex items-center gap-2">
                  <Quote className="text-muted-foreground size-4" />
                  <p className="text-sm font-medium">Customer understanding</p>
                </div>
                <p className="text-muted-foreground text-sm leading-6">
                  &ldquo;Growth came from listening more carefully, asking better questions.&rdquo;
                </p>
                <p className="text-muted-foreground mt-2 text-xs">
                  Sample source quote · Preview data
                </p>
              </div>

              <div className="border-border rounded-lg border p-4">
                <div className="mb-2 flex items-center gap-2">
                  <Quote className="text-muted-foreground size-4" />
                  <p className="text-sm font-medium">Consistency and progress</p>
                </div>
                <p className="text-muted-foreground text-sm leading-6">
                  &ldquo;Sustainable progress does not happen overnight.&rdquo;
                </p>
                <p className="text-muted-foreground mt-2 text-xs">
                  Sample source quote · Preview data
                </p>
              </div>
            </div>

            <Link
              href={`/c/${clientId}/knowledge-vault`}
              className="text-foreground mt-4 inline-flex items-center text-sm font-medium hover:underline"
            >
              View Knowledge Vault
            </Link>
          </div>
        </CardContent>
      </Card>

      <p className="text-muted-foreground text-xs leading-5">
        Frontend preview: draft content, provider information, pillar, and source quotes are sample
        data. Saving the choice and loading real post sources will be connected to the backend.
      </p>
    </div>
  )
}
