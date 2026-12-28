import { after, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { MAX_BYTES } from '@/lib/intake/store-document'
import { extractText, extensionOf } from '@/lib/posts/extract-text'
import { parseVtt } from '@/lib/transcripts/parse'
import { processTranscript } from '@/lib/transcripts/process'
import { generateVoiceCardIfReady } from '@/lib/brand/voice-card'
import { matchSpeaker, speakerLabelsIn } from '@/lib/transcripts/speakers'

/**
 * The operator uploading an interview transcript for a client.
 *
 * Section 3.2 of the Phase 4 guide. Same shape as the documents route next
 * door - the operator's own session, row-level security decides ownership -
 * with three differences. Only .vtt, .txt and .docx are accepted, because
 * nothing emits a PDF transcript and accepting one means accepting a PDF of
 * something else. The row goes to transcripts, not source_documents, so a
 * transcript can never reach the gold set or the retrieval query. And
 * extraction runs after the response, the same pattern as fit scoring in
 * /api/apply: a forty-minute transcript is a slow model call and the
 * operator should not watch a spinner for it.
 */

const TRANSCRIPT_EXTENSIONS = ['.vtt', '.txt', '.docx']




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

  // A client's own login can read its own client row, so the signed-in check
  // above does not by itself establish an operator. RLS would stop the insert
  // either way, but a client user should be told it has no business here
  // rather than watch a file upload and get a 500.
  const { data: operator } = await supabase
    .from('operators')
    .select('id')
    .eq('id', operatorId)
    .maybeSingle()

  if (!operator) {
    return NextResponse.json({ error: 'Operator access is required.' }, { status: 403 })
  }

  // Confirms, through RLS, that the client is theirs.
  const { data: client } = await supabase
    .from('clients')
    .select('id, name')
    .eq('id', clientId)
    .maybeSingle()

  if (!client) {
    return NextResponse.json({ error: 'No such client.' }, { status: 404 })
  }

  const form = await request.formData().catch(() => null)
  const file = form?.get('file')

  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'A file is required.' }, { status: 400 })
  }

  const ext = extensionOf(file.name)

  if (!TRANSCRIPT_EXTENSIONS.includes(ext)) {
    return NextResponse.json(
      { error: 'Only .vtt, .txt and .docx transcripts are accepted.' },
      { status: 400 }
    )
  }

  // The same 4 MB as store-document.ts, for the same reason: Vercel caps the
  // request body at 4.5 MB. A sixty-minute interview is about 60 KB, so this
  // limit is nowhere near a real transcript.
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: 'Files must be 4 MB or smaller.' }, { status: 400 })
  }

  // Clean text first, before anything is stored. A transcript row whose
  // content is empty is worse than a rejected upload: extraction would run
  // on nothing and mark it processed.
  let content: string

  if (ext === '.vtt') {
    content = parseVtt(await file.text())
  } else {
    const extracted = await extractText(file)
    if (!extracted.ok) {
      return NextResponse.json({ error: extracted.reason }, { status: 400 })
    }
    content = extracted.text
  }

  if (!content.trim()) {
    return NextResponse.json({ error: 'That file has no readable text.' }, { status: 400 })
  }

  // Which speaker is the client, settled here and not guessed later.
  //
  // This used to be `clients.name`. That is a field the operator typed into
  // the CRM, and the filters match it against the transcript's speaker label
  // with an exact comparison - so "Morgan Reyes" worked and "Morgan",
  // "Morgan Reyes (she/her)" and "Morgan Reyes - Northgate" each dropped every
  // item. Zoom and Meet both label cues with a display name, which routinely
  // carries a pronoun or a company, so the two strings had no reason to agree.
  //
  // `clients.name` stays the default, because it is right whenever the
  // operator named the client after the label. What changes is that a label
  // which matches nothing in the file is now a rejected upload naming the real
  // options, instead of a stored transcript that quietly yields nothing.
  const labels = speakerLabelsIn(content)

  if (labels.length === 0) {
    return NextResponse.json(
      {
        error:
          'No speaker labels found in that transcript. The vault filters need "Name:" ' +
          'prefixes to tell the client\'s words from the interviewer\'s.',
      },
      { status: 400 }
    )
  }

  const requested = form?.get('clientSpeaker')
  const clientSpeaker = typeof requested === 'string' && requested.trim() ? requested.trim() : client.name

  const matched = matchSpeaker(labels, clientSpeaker)

  if (!matched) {
    return NextResponse.json(
      {
        error: `No speaker in that transcript is labelled "${clientSpeaker}". Send clientSpeaker as one of the labels below.`,
        clientSpeaker,
        speakerLabels: labels,
      },
      { status: 400 }
    )
  }

  const safeName = file.name.replace(/[^\w.\-]+/g, '-')
  const storagePath = `${clientId}/${crypto.randomUUID()}-${safeName}`

  const { error: uploadError } = await supabase.storage
    .from('client-files')
    .upload(storagePath, await file.arrayBuffer(), {
      contentType: file.type || undefined,
    })

  if (uploadError) {
    return NextResponse.json({ error: 'Could not upload the file.' }, { status: 500 })
  }

  // processed_at stays null until extraction succeeds. That null is the
  // retry affordance: stored but unprocessed is a correct state with a
  // "Process again" button next to it.
  const { data: transcript, error: rowError } = await supabase
    .from('transcripts')
    .insert({
      client_id: clientId,
      storage_path: storagePath,
      filename: file.name,
      source_format: ext.slice(1) as 'vtt' | 'txt' | 'docx',
      content,
    })
    .select('id')
    .single()

  if (rowError || !transcript) {
    // Take the object back out. Without this the file stays in the bucket with
    // no row pointing at it, so nothing will ever show it to the operator or
    // clean it up, and a retry adds a second copy.
    await supabase.storage
      .from('client-files')
      .remove([storagePath])
      .catch(() => {})

    return NextResponse.json({ error: 'Could not record the transcript.' }, { status: 500 })
  }

  // The upload succeeded. Extraction is a separate outcome, and the row
  // says so: if it fails, processed_at stays null and nothing partial is
  // saved. Rule 5.
  after(async () => {
    try {
      await processTranscript(supabase, {
        transcriptId: transcript.id,
        clientId,
        clientSpeaker: matched,
        content,
      })

      // A cold start client - fewer than five posts of their own - has no
      // Voice Card yet, because generating one before the interview would
      // mean generating it from self-description. This is the interview.
      // Inside the same try as the extraction, and after it, so a transcript
      // that failed to process never becomes the basis of a voice.
      await generateVoiceCardIfReady(supabase, clientId)
    } catch (e) {
      console.error('[transcripts] extraction failed for', transcript.id, e)
    }
  })

  return NextResponse.json({ ok: true, transcriptId: transcript.id })
}

