import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { extractText, extensionOf } from '@/lib/posts/extract-text'

/**
 * Putting one uploaded file into a client's material.
 *
 * Three routes do this: the client's onboarding form, the client's own
 * add-documents link afterwards, and the operator uploading on the client's
 * behalf. They differ only in who is allowed to call them and which Supabase
 * client they pass, so the validation, storage, extraction and insert live
 * here once.
 *
 * The caller supplies the Supabase client deliberately. The token routes have
 * no session and must use the admin client; the operator route uses their own
 * session so row-level security and the storage policy both apply as normal.
 */

export const DocumentType = z.enum(['past_post', 'reference_post', 'brand_kit'])
export type DocumentType = z.infer<typeof DocumentType>

/**
 * 4 MB, not 5.
 *
 * Vercel caps a serverless request body at 4.5 MB, so a 5 MB limit is one the
 * platform rejects before any of this code runs - passing locally and failing
 * in production with a bare 413 that says nothing about files. 4 leaves room
 * for the multipart overhead.
 */
export const MAX_BYTES = 4 * 1024 * 1024

const DOC_EXTENSIONS = ['.txt', '.md', '.docx', '.pdf']
const IMAGE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg']

export function allowedExtensions(type: DocumentType) {
  return type === 'brand_kit' ? [...DOC_EXTENSIONS, ...IMAGE_EXTENSIONS] : DOC_EXTENSIONS
}

/** The accept attribute for a file input of this type. */
export function acceptFor(type: DocumentType) {
  return allowedExtensions(type).join(',')
}

export type StoreResult =
  { ok: true; path: string; hasText: boolean } | { ok: false; status: number; error: string }

export async function storeDocument(
  // Left on the default generics so both callers fit: the admin client comes
  // from supabase-js and the operator's from @supabase/ssr. Neither is
  // parameterised with the generated Database type, so narrowing here would
  // only reject them both. This helper touches one table and one bucket.
  supabase: SupabaseClient,
  { clientId, file, type }: { clientId: string; file: File; type: DocumentType }
): Promise<StoreResult> {
  if (!allowedExtensions(type).includes(extensionOf(file.name))) {
    return { ok: false, status: 400, error: 'That file type is not accepted here.' }
  }

  if (file.size > MAX_BYTES) {
    return { ok: false, status: 400, error: 'Files must be 4 MB or smaller.' }
  }

  const safeName = file.name.replace(/[^\w.\-]+/g, '-')
  const storagePath = `${clientId}/${crypto.randomUUID()}-${safeName}`

  const { error: uploadError } = await supabase.storage
    .from('client-files')
    .upload(storagePath, await file.arrayBuffer(), {
      contentType: file.type || undefined,
    })

  if (uploadError) {
    return { ok: false, status: 500, error: 'Could not upload the file.' }
  }

  // Pull the text out, whatever the format.
  //
  // Without this the row carries a storage_path and nothing else, and every
  // later stage is blind: the Voice Card has no writing to learn a voice from,
  // and embedding refuses a document with no content. The file stays in
  // storage either way - this is a copy, not a move.
  //
  // A failure here does not fail the upload. A corrupt or password-protected
  // file still gets stored, and the past-posts screen shows the operator that
  // its text is missing - better than rejecting a file the client believes
  // they have sent.
  const extracted = await extractText(file)
  const content = extracted.ok ? extracted.text : null
  if (!extracted.ok) {
    console.warn('[upload] no text from', file.name, '-', extracted.reason)
  }

  const { error: rowError } = await supabase
    .from('source_documents')
    .insert({ client_id: clientId, type, storage_path: storagePath, content })

  if (rowError) {
    return { ok: false, status: 500, error: 'Could not record the file.' }
  }

  return { ok: true, path: storagePath, hasText: Boolean(content) }
}
