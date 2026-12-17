'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'

/**
 * The Knowledge Vault, by hand.
 *
 * Phase 3 builds the store and the screen only. Extraction from interview
 * transcripts is Phase 4, and it writes to this same table - so the shape has
 * to be right now, while there is still only one writer to fix.
 *
 * No model call anywhere in this file.
 */

const Item = z.object({
  clientId: z.uuid(),
  content: z.string().min(1).max(2000),
  category: z.string().max(80).nullable(),
  // Required, not nullable. Section 10 of the Phase 4 guide asks that every
  // vault item carry a verbatim quote, and this action is the one writer that
  // did not. post_sources points at pov_items, so an item with no quote makes
  // a post that cites an assertion nobody can source - which is the product's
  // central claim with a hole in it. Migration 0008 enforces the same rule in
  // the database, because a rule that lives in one caller is a rule the next
  // caller does not know about.
  //
  // 4000, because a quote is sometimes a whole post rather than a sentence
  // from a call. The operator's own posts run 80 to 350 words - up to about
  // 2,400 characters - and the old 2,000 cap would have rejected the longest
  // of them with a validation message about length, on paste.
  quote: z.string().trim().min(1, 'A vault item needs the words it came from.').max(4000),
})

async function requireOperator() {
  const supabase = await createClient()
  const { data: claims } = await supabase.auth.getClaims()
  const id = claims?.claims?.sub
  if (!id) return null

  const { data: operator } = await supabase
    .from('operators')
    .select('id')
    .eq('id', id)
    .maybeSingle()
  return operator ? supabase : null
}

/** Empty strings become null, so a blank field is not stored as "". */
function blankToNull(s: string | null) {
  const t = s?.trim()
  return t ? t : null
}

export async function addPovItem(input: z.input<typeof Item>) {
  const parsed = Item.safeParse(input)
  if (!parsed.success) return { error: parsed.error.issues[0].message }

  const supabase = await requireOperator()
  if (!supabase) return { error: 'You are not signed in as an operator.' }

  const { clientId, content, category, quote } = parsed.data

  const { error } = await supabase.from('pov_items').insert({
    client_id: clientId,
    content: content.trim(),
    category: blankToNull(category),
    quote,
  })

  if (error) return { error: 'Could not save that item.' }

  revalidatePath(`/c/${clientId}/vault`)
  return { ok: true }
}

const Update = Item.extend({ id: z.uuid() })

export async function updatePovItem(input: z.input<typeof Update>) {
  const parsed = Update.safeParse(input)
  if (!parsed.success) return { error: parsed.error.issues[0].message }

  const supabase = await requireOperator()
  if (!supabase) return { error: 'You are not signed in as an operator.' }

  const { id, clientId, content, category, quote } = parsed.data

  const { error } = await supabase
    .from('pov_items')
    .update({
      content: content.trim(),
      category: blankToNull(category),
      quote,
    })
    .eq('id', id)
    // Belt and braces. RLS already restricts this to the operator's own
    // clients; this stops a client_id in the form from reaching a row that
    // belongs to another of their clients.
    .eq('client_id', clientId)

  if (error) return { error: 'Could not save your changes.' }

  revalidatePath(`/c/${clientId}/vault`)
  return { ok: true }
}

export async function deletePovItem(clientId: string, id: string) {
  const supabase = await requireOperator()
  if (!supabase) return { error: 'You are not signed in as an operator.' }

  const { error } = await supabase.from('pov_items').delete().eq('id', id).eq('client_id', clientId)

  if (error) return { error: 'Could not delete that item.' }

  revalidatePath(`/c/${clientId}/vault`)
  return { ok: true }
}
