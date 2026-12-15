import { after, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { MAX_BYTES } from '@/lib/intake/store-document'
import { extractText, extensionOf } from '@/lib/posts/extract-text'
import { parseVtt } from '@/lib/transcripts/parse'
import { extractInsights } from '@/lib/vault/extract'
import { filterInsights } from '@/lib/vault/filter'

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

type Supabase = Awaited<ReturnType<typeof createClient>>

/**
 * The distinct speaker labels in a parsed transcript, in the order they first
 * speak.
 *
 * The filters in 4.3 scope the verbatim check to turns belonging to one
 * speaker, so the label they are given has to be a label that is actually in
 * the file. Deriving the list here means a mismatch can be reported with the
 * real options in it, rather than discovered as an empty vault.
 */
export function speakerLabelsIn(content: string): string[] {
  const labels = new Set<string>()

  for (const turn of content.split(/\n{2,}/)) {
    const match = turn.match(/^([^:\r\n]{1,80}):\s/)
    if (match) labels.add(match[1].trim())
  }

  return [...labels]
}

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

  const matched = labels.find(
    (label) => label.replace(/\s+/g, ' ').toLowerCase() === clientSpeaker.replace(/\s+/g, ' ').toLowerCase()
  )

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
    } catch (e) {
      console.error('[transcripts] extraction failed for', transcript.id, e)
    }
  })

  return NextResponse.json({ ok: true, transcriptId: transcript.id })
}

/**
 * Extract, filter, write to the vault, then mark the transcript processed.
 * In that order, and the mark comes last: a transcript marked processed
 * with no vault items is a lie the operator finds out about three days
 * later.
 */
async function processTranscript(
  supabase: Supabase,
  {
    transcriptId,
    clientId,
    clientSpeaker,
    content,
  }: { transcriptId: string; clientId: string; clientSpeaker: string; content: string }
) {
  const { items } = await extractInsights(content)

  const { items: kept, counts } = filterInsights({
    items,
    transcript: content,
    clientSpeaker,
  })

  // A run where many items fail the verbatim check is a prompt problem.
  // The counts are how anyone finds out, so they are logged, not swallowed.
  console.log('[transcripts] kept', counts.kept, 'of', items.length, counts)

  // Nothing survived out of something extracted. The upload route already
  // checked that `clientSpeaker` is a label in this file, so this is not the
  // mismatch it used to be - but it is still the one outcome that must not be
  // recorded as a success. Throwing leaves processed_at null, which is the
  // retry state, instead of marking the transcript done with item_count 0 and
  // leaving the operator to read it as a quiet interview.
  if (items.length > 0 && kept.length === 0) {
    throw new Error(
      `All ${items.length} extracted items were discarded for "${clientSpeaker}" ` +
        `(${JSON.stringify(counts)}). Transcript left unprocessed for a retry.`
    )
  }

  if (kept.length > 0) {
    const { error } = await supabase.from('pov_items').insert(
      kept.map((item) => ({
        client_id: clientId,
        transcript_id: transcriptId,
        content: item.text,
        category: item.type,
        quote: item.quote,
      }))
    )

    if (error) {
      throw new Error(`Could not save vault items: ${error.message}`)
    }
  }

  const { error } = await supabase
    .from('transcripts')
    .update({ processed_at: new Date().toISOString(), item_count: kept.length })
    .eq('id', transcriptId)

  if (error) {
    throw new Error(`Could not mark transcript processed: ${error.message}`)
  }
}