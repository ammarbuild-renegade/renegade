'use client'

import { useState, useTransition } from 'react'
import { Library, Pencil, Plus, Save, Trash2, X } from 'lucide-react'
import { addPovItem, deletePovItem, updatePovItem } from './actions'
import { EmptyState } from '@/components/empty-state'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'

export type PovItem = {
  id: string
  content: string
  category: string | null
  quote: string | null
  created_at: string
}

/**
 * The Knowledge Vault screen.
 *
 * Phase 4 fills this from transcripts; for now the operator types items in
 * after an interview. The quote is given its own field and shown on every row
 * because it is what makes a post traceable back to something the client
 * actually said. An item with no quote is an assertion nobody can source.
 */
export function Vault({ clientId, items }: { clientId: string; items: PovItem[] }) {
  const [pending, startTransition] = useTransition()
  const [message, setMessage] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)

  const [content, setContent] = useState('')
  const [category, setCategory] = useState('')
  const [quote, setQuote] = useState('')

  function run(fn: () => Promise<{ error?: string; ok?: boolean }>, after?: () => void) {
    setMessage(null)
    startTransition(async () => {
      const r = await fn()
      if (r.error) setMessage(r.error)
      else after?.()
    })
  }

  function clear() {
    setContent('')
    setCategory('')
    setQuote('')
    setEditing(null)
  }

  return (
    <div className="flex flex-col gap-8">
      <section className="border-border rounded-lg border p-4">
        <h2 className="font-display mb-3 text-lg font-semibold">
          {editing ? 'Edit item' : 'Add an item'}
        </h2>

        <div className="flex flex-col gap-3">
          <div>
            <label className="mb-1 block text-sm font-medium">The point</label>
            <Textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={3}
              placeholder="What the client believes, knows or has proved — in one or two sentences."
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium">
              Their words <span className="text-muted-foreground font-normal">(required)</span>
            </label>
            <Textarea
              value={quote}
              onChange={(e) => setQuote(e.target.value)}
              rows={3}
              required
              aria-required="true"
              placeholder="Paste what they actually said. This is what makes a post traceable."
            />
            <p className="text-muted-foreground mt-1 text-sm">
              Without it the item cannot be traced back to the client, and nor can any post built
              from it. Extraction from a transcript fills this in for you — type one here only for
              something the interview missed.
            </p>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium">
              Category <span className="text-muted-foreground font-normal">(optional)</span>
            </label>
            <Input
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="e.g. belief, story, proof, objection, process"
              maxLength={80}
            />
          </div>

          <div className="flex items-center gap-3">
            <Button
              disabled={pending || !content.trim() || !quote.trim()}
              onClick={() =>
                run(
                  () =>
                    editing
                      ? updatePovItem({
                          id: editing,
                          clientId,
                          content,
                          category,
                          quote,
                        })
                      : addPovItem({ clientId, content, category, quote }),
                  clear
                )
              }
            >
              {editing ? <Save size={16} strokeWidth={1.75} /> : <Plus size={16} strokeWidth={2} />}
              {pending ? 'Saving…' : editing ? 'Save changes' : 'Add to vault'}
            </Button>

            {editing && (
              <Button variant="outline" onClick={clear} disabled={pending}>
                <X size={16} strokeWidth={2} />
                Cancel
              </Button>
            )}

            {message && <span className="text-destructive text-sm">{message}</span>}
          </div>
        </div>
      </section>

      <section>
        <h2 className="font-display mb-3 text-lg font-semibold">
          In the vault{' '}
          <span className="text-muted-foreground text-sm font-normal">({items.length})</span>
        </h2>

        {items.length === 0 ? (
          <EmptyState icon={Library} title="Nothing in the vault yet">
            The vault fills up after the first interview &mdash; every point the client made, with
            the words they used. Posts are written from these, and each one links back to the item
            it came from.
          </EmptyState>
        ) : (
          <ul className="flex flex-col gap-3">
            {items.map((item) => (
              <li key={item.id} className="border-border rounded-lg border p-4">
                <div className="flex items-start gap-3">
                  <div className="flex-1">
                    <p className="text-sm">{item.content}</p>

                    {item.quote ? (
                      <blockquote className="border-brand/40 text-muted-foreground mt-3 border-l-2 pl-3 text-sm italic">
                        {item.quote}
                      </blockquote>
                    ) : (
                      <p className="text-muted-foreground mt-3 text-xs italic">
                        No quote. Nothing written from this can be sourced back to the client.
                      </p>
                    )}

                    {item.category && (
                      <span className="text-muted-foreground mt-3 inline-block font-mono text-xs tracking-[0.15em] uppercase">
                        {item.category}
                      </span>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <button
                      type="button"
                      className="text-muted-foreground hover:text-foreground hover:bg-muted inline-flex items-center gap-1.5 rounded px-1.5 py-1 text-xs transition-colors"
                      onClick={() => {
                        setEditing(item.id)
                        setContent(item.content)
                        setCategory(item.category ?? '')
                        setQuote(item.quote ?? '')
                        window.scrollTo({ top: 0, behavior: 'smooth' })
                      }}
                    >
                      <Pencil size={13} strokeWidth={1.75} />
                      Edit
                    </button>
                    <button
                      type="button"
                      className="text-muted-foreground hover:text-destructive hover:bg-muted inline-flex items-center gap-1.5 rounded px-1.5 py-1 text-xs transition-colors"
                      disabled={pending}
                      onClick={() => run(() => deletePovItem(clientId, item.id))}
                    >
                      <Trash2 size={13} strokeWidth={1.75} />
                      Delete
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
