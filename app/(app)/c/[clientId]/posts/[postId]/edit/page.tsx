'use client'

import { use, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Check, FileText, Lightbulb } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

const initialContent = `A business grows when it stops guessing what customers need and starts listening to what they actually say.

That shift changed how I think about building products and serving people. Instead of chasing every new trend, I began paying more attention to the problems our customers were trying to solve.

It sounds simple, but listening takes discipline. You have to ask questions, accept feedback, and sometimes change a decision you were convinced was right.

I believe founders should spend less time trying to look successful and more time understanding the people they are building for.

Real progress comes from doing the basics well, learning from mistakes, and staying consistent.`

const hookOptions = [
  'A business grows when it starts listening to its customers.',
  'One of the biggest lessons in business is learning to listen.',
  'Not every business problem needs a new strategy. Sometimes it needs better listening.',
  'Customer feedback can teach you more than the latest business trend.',
]

export default function PostEditorPage({
  params,
}: {
  params: Promise<{ clientId: string; postId: string }>
}) {
  const { clientId, postId } = use(params)

  const [content, setContent] = useState(initialContent)
  const [selectedHook, setSelectedHook] = useState<string | null>(hookOptions[0])

  const wordCount = content.trim().split(/\s+/).filter(Boolean).length

  return (
    <div className="space-y-8 pb-10">
      {/* Header */}
      <div className="space-y-3">
        <Link
          href={`/c/${clientId}/posts/${postId}`}
          className="text-muted-foreground hover:text-foreground inline-flex items-center gap-2 text-sm transition"
        >
          <ArrowLeft className="size-4" />
          Back to Draft Comparison
        </Link>

        <div>
          <p className="text-muted-foreground text-sm">Content Studio / Post Editor</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Edit your post</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Review the selected draft and choose an opening hook.
          </p>
        </div>
      </div>

      {/* Status */}
      <Card>
        <CardContent className="flex items-center justify-between gap-4 py-4">
          <div className="flex items-center gap-3">
            <FileText className="text-muted-foreground size-5" />
            <div>
              <p className="text-sm font-medium">Post status</p>
              <p className="text-muted-foreground text-xs">This post is currently in draft.</p>
            </div>
          </div>

          <span className="border-border bg-muted rounded-full border px-3 py-1 text-xs font-medium">
            Draft
          </span>
        </CardContent>
      </Card>

      {/* Editor */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Post content</CardTitle>
          <CardDescription>
            Edit the selected draft while keeping the founder&apos;s voice.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-3">
          <textarea
            value={content}
            onChange={(event) => setContent(event.target.value)}
            rows={15}
            className="border-border bg-background text-foreground focus-visible:ring-ring w-full resize-y rounded-lg border p-4 text-sm leading-7 transition outline-none focus-visible:ring-2"
            placeholder="Write your post here..."
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-muted-foreground text-xs">
              Your edits are currently held in this page preview.
            </p>
            <p className="text-sm font-medium tabular-nums">
              {wordCount} words
              <span className="text-muted-foreground ml-1 font-normal">/ 80–350 recommended</span>
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Hook options */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Lightbulb className="text-muted-foreground size-4" />
            <CardTitle className="text-base">Opening hook options</CardTitle>
          </div>
          <CardDescription>Choose one opening line for the post.</CardDescription>
        </CardHeader>

        <CardContent className="space-y-3">
          {hookOptions.map((hook, index) => {
            const isSelected = selectedHook === hook

            return (
              <button
                key={hook}
                type="button"
                onClick={() => setSelectedHook(hook)}
                aria-pressed={isSelected}
                className={`flex w-full items-start gap-3 rounded-lg border p-4 text-left transition ${
                  isSelected ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50'
                }`}
              >
                <span className="border-border flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-medium">
                  {String.fromCharCode(65 + index)}
                </span>

                <span className="flex-1 text-sm leading-6">{hook}</span>

                {isSelected && <Check className="text-primary mt-1 size-4 shrink-0" />}
              </button>
            )
          })}

          {selectedHook && (
            <p className="text-muted-foreground pt-2 text-xs">
              Selected hook: {String.fromCharCode(65 + hookOptions.indexOf(selectedHook))}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Preview note */}
      <div className="border-border bg-muted/30 rounded-lg border p-4">
        <p className="text-sm font-medium">Frontend preview</p>
        <p className="text-muted-foreground mt-1 text-sm leading-6">
          The editor, word count, and hook selection work locally. Loading the chosen draft and hook
          options from the database, and saving changes, will be connected during backend
          integration. The post status remains Draft; status transitions are part of Phase 5.
        </p>
      </div>
    </div>
  )
}
