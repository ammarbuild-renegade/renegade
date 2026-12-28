'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { splitPosts, SPLIT_STRATEGIES, type SplitStrategy } from '@/lib/posts/split'

const Input = z.object({
  documentId: z.uuid(),
  // Derived, not retyped. See the note on SPLIT_STRATEGIES.
  strategy: z.enum(SPLIT_STRATEGIES),
})

/**
 * Turns one uploaded document of many posts into one row per post.
 *
 * The original row is replaced rather than kept. Leaving it would put the
 * whole blob in the gold set alongside its own contents, so the same writing
 * would be counted twice and the Voice Card would weight it accordingly.
 * Every new row keeps the original storage_path, so provenance survives and
 * the file itself is never touched.
 */
export async function splitDocument(documentId: string, strategy: SplitStrategy) {
  const parsed = Input.safeParse({ documentId, strategy })
  if (!parsed.success) return { error: 'Invalid request.' }

  const supabase = await createClient()

  // Read through the operator's own client so row-level security decides
  // whether this document is theirs. The admin client is used below only to
  // fetch the file, which RLS does not cover.
  const { data: doc } = await supabase
    .from('source_documents')
    .select('id, client_id, type, content, storage_path')
    .eq('id', parsed.data.documentId)
    .single()

  if (!doc) return { error: 'Document not found.' }
  if (doc.type !== 'past_post') return { error: 'Only past posts can be split.' }

  // Prefer the stored text. Fall back to the file for documents uploaded
  // before the upload route started extracting it.
  let text = doc.content ?? ''
  if (!text && doc.storage_path) {
    const { data: file } = await createAdminClient()
      .storage.from('client-files')
      .download(doc.storage_path)
    if (file) text = await file.text()
  }

  if (!text.trim()) return { error: 'This document has no readable text.' }

  const posts = splitPosts(text, parsed.data.strategy)
  if (posts.length < 2) {
    return { error: 'That split produced nothing to separate. Try another option.' }
  }

  const { error: insertError } = await supabase.from('source_documents').insert(
    posts.map((content) => ({
      client_id: doc.client_id,
      type: 'past_post' as const,
      content,
      storage_path: doc.storage_path,
    }))
  )

  if (insertError) return { error: 'Could not save the split posts.' }

  // Only once the replacements are safely stored. A failure above leaves the
  // original intact rather than losing the writing entirely.
  const { error: deleteError } = await supabase.from('source_documents').delete().eq('id', doc.id)

  if (deleteError) {
    return { error: `Saved ${posts.length} posts, but could not remove the original document.` }
  }

  revalidatePath(`/c/${doc.client_id}`)
  revalidatePath(`/c/${doc.client_id}/material`)

  return { ok: true, count: posts.length }
}

/**
 * Removes one document, and its file when nothing else needs it.
 *
 * The file is shared, which is the part that is easy to get wrong: splitting a
 * document gives every resulting post the original's storage_path, so deleting
 * one of thirty-three split posts must not take the file the other
 * thirty-two came from. The object only goes when no row references it.
 *
 * Deleting is through the operator's own session, so row-level security
 * decides whether the document is theirs, and the storage policy decides the
 * same for the file.
 */
export async function deleteDocument(documentId: string) {
  const parsed = z.uuid().safeParse(documentId)
  if (!parsed.success) return { error: 'Invalid request.' }

  const supabase = await createClient()

  const { data: doc } = await supabase
    .from('source_documents')
    .select('id, client_id, storage_path')
    .eq('id', parsed.data)
    .single()

  if (!doc) return { error: 'Document not found.' }

  const { error: deleteError } = await supabase.from('source_documents').delete().eq('id', doc.id)

  if (deleteError) return { error: 'Could not remove that document.' }

  if (doc.storage_path) {
    const { count } = await supabase
      .from('source_documents')
      .select('id', { count: 'exact', head: true })
      .eq('storage_path', doc.storage_path)

    if (!count) {
      // A failure here leaves an unreferenced file in the bucket and nothing
      // else wrong, so it is not worth reporting to the operator as a failed
      // delete - the row is gone and the app agrees it is gone.
      const { error: fileError } = await supabase.storage
        .from('client-files')
        .remove([doc.storage_path])

      if (fileError) console.warn('[delete] orphaned file', doc.storage_path, fileError.message)
    }
  }

  revalidatePath(`/c/${doc.client_id}`)
  revalidatePath(`/c/${doc.client_id}/material`)

  return { ok: true }
}
