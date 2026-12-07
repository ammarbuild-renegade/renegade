import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { DocumentType, storeDocument } from '@/lib/intake/store-document'

/**
 * The operator adding a file to a client's material.
 *
 * A route handler rather than a server action because of the body: Vercel caps
 * a request at 4.5 MB and the client posts one file per request, which keeps
 * each one well inside that and lets the screen report a single bad file
 * without losing the rest of the batch.
 *
 * This runs on the operator's own session, not the admin client. Row-level
 * security and the storage policy then both check that this operator owns this
 * client, so a clientId in the URL that belongs to someone else fails in the
 * database rather than relying on a check here being correct.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ clientId: string }> }
) {
  const { clientId } = await params

  const supabase = await createClient()
  const { data: claims } = await supabase.auth.getClaims()
  const operatorId = claims?.claims?.sub

  if (!operatorId) {
    return NextResponse.json({ error: 'You are not signed in.' }, { status: 401 })
  }

  // Confirms this is an operator and, through RLS, that the client is theirs.
  // A client-user session reaches neither table.
  const { data: client } = await supabase
    .from('clients')
    .select('id')
    .eq('id', clientId)
    .maybeSingle()

  if (!client) {
    return NextResponse.json({ error: 'No such client.' }, { status: 404 })
  }

  const form = await request.formData().catch(() => null)
  const file = form?.get('file')
  const parsedType = DocumentType.safeParse(form?.get('type'))

  if (!(file instanceof File) || !parsedType.success) {
    return NextResponse.json({ error: 'A file and a valid type are required.' }, { status: 400 })
  }

  const result = await storeDocument(supabase, { clientId, file, type: parsedType.data })

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }

  return NextResponse.json({ ok: true, path: result.path, hasText: result.hasText })
}
