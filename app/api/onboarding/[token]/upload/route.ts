import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { checkToken } from '@/lib/onboarding/token'
import { DocumentType, storeDocument } from '@/lib/intake/store-document'

/**
 * A client uploading one of their own files, by token.
 *
 * Accepts a token that has already been used, unlike the questionnaire route
 * next door - see the note on checkToken. Expiry still applies, so the link
 * stops working on the date the operator saw when they sent it.
 */
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params

  const check = await checkToken(token, { allowUsed: true })

  if (!check.ok) {
    return NextResponse.json(
      { error: 'This link is not valid.', reason: check.reason },
      { status: check.reason === 'unknown' ? 404 : 410 }
    )
  }

  const form = await request.formData().catch(() => null)
  const file = form?.get('file')
  const parsedType = DocumentType.safeParse(form?.get('type'))

  if (!(file instanceof File) || !parsedType.success) {
    return NextResponse.json({ error: 'A file and a valid type are required.' }, { status: 400 })
  }

  // No session on this route, so the admin client. The client id comes from
  // the token rather than from anything the caller sent.
  const result = await storeDocument(createAdminClient(), {
    clientId: check.clientId,
    file,
    type: parsedType.data,
  })

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }

  return NextResponse.json({ ok: true, path: result.path, hasText: result.hasText })
}
