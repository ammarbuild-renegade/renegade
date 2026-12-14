import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { extractText } from '@/lib/posts/extract-text'
import { parseVtt } from '@/lib/transcripts/parse'

const MAX_FILE_SIZE = 4 * 1024 * 1024

const ALLOWED_TYPES = {
  '.vtt': 'vtt',
  '.txt': 'txt',
  '.docx': 'docx',
} as const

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

  const { data: operator } = await supabase
    .from('operators')
    .select('id')
    .eq('id', operatorId)
    .maybeSingle()

  if (!operator) {
    return NextResponse.json({ error: 'Operator access is required.' }, { status: 403 })
  }

  const { data: client } = await supabase
    .from('clients')
    .select('id')
    .eq('id', clientId)
    .maybeSingle()

  if (!client) {
    return NextResponse.json({ error: 'Client not found or access denied.' }, { status: 404 })
  }

  const form = await request.formData().catch(() => null)
  const file = form?.get('file')

  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'Please select a transcript file.' }, { status: 400 })
  }

  const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase()
  const sourceFormat = ALLOWED_TYPES[extension as keyof typeof ALLOWED_TYPES]

  if (!sourceFormat) {
    return NextResponse.json(
      { error: 'Only .vtt, .txt and .docx files are accepted.' },
      { status: 400 }
    )
  }

  if (file.size === 0 || file.size > MAX_FILE_SIZE) {
    return NextResponse.json(
      { error: 'File must be non-empty and no larger than 4 MB.' },
      { status: 400 }
    )
  }

  let content: string

  if (sourceFormat === 'vtt') {
    content = parseVtt(await file.text())
    if (!content.trim()) {
      return NextResponse.json(
        { error: 'No readable transcript cues were found in this VTT file.' },
        { status: 400 }
      )
    }
  } else {
    const extracted = await extractText(file)
    if (!extracted.ok) {
      return NextResponse.json({ error: extracted.reason }, { status: 400 })
    }
    content = extracted.text

    if (!content.trim()) {
      return NextResponse.json(
        { error: 'No readable text was found in this file.' },
        { status: 400 }
      )
    }
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
  const storagePath = `${clientId}/transcripts/${crypto.randomUUID()}-${safeName}`

  const { error: uploadError } = await supabase.storage
    .from('client-files')
    .upload(storagePath, file, {
      contentType: file.type || 'application/octet-stream',
      upsert: false,
    })

  if (uploadError) {
    return NextResponse.json(
      { error: `Could not store the original file: ${uploadError.message}` },
      { status: 500 }
    )
  }

  const { data: transcript, error: insertError } = await supabase
    .from('transcripts')
    .insert({
      client_id: clientId,
      storage_path: storagePath,
      filename: file.name,
      source_format: sourceFormat,
      content,
      processed_at: null,
      item_count: null,
    })
    .select('id')
    .single()

  if (insertError) {
    await supabase.storage.from('client-files').remove([storagePath])

    return NextResponse.json(
      { error: `Could not save transcript record: ${insertError.message}` },
      { status: 500 }
    )
  }

  return NextResponse.json({
    ok: true,
    transcriptId: transcript.id,
  })
}
