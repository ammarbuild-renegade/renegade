'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { processTranscript } from '@/lib/transcripts/process'
import { matchSpeaker, speakerLabelsIn } from '@/lib/transcripts/speakers'

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>

const Id = z.string().uuid()

/**
 * Returns a client scoped to the signed-in operator, or null.
 *
 * Same check as the applications queue: the operators table, not just a
 * signed-in session, because Phase 5 gives clients logins of their own.
 */
async function requireOperator(): Promise<SupabaseServerClient | null> {
  const supabase = await createClient()
  const { data: claims } = await supabase.auth.getClaims()
  const operatorId = claims?.claims?.sub

  if (!operatorId) return null

  const { data: operator } = await supabase
    .from('operators')
    .select('id')
    .eq('id', operatorId)
    .maybeSingle()

  return operator ? supabase : null
}

/**
 * Run extraction again on a transcript that is still unprocessed.
 *
 * The upload route already tried once, in after(), and left processed_at
 * null when it failed - that null is the retry state this action exists
 * for. The operator picks which speaker is the client, because the row
 * does not store the label the first attempt used, and guessing it here
 * would scope the verbatim check to the wrong person's turns.
 *
 * Synchronous on purpose: the operator pressed a button and is watching
 * this row, so the answer - done, or the reason it failed - belongs in
 * the response, not in a log they will never see.
 */
export async function processTranscriptAgain(
  clientId: string,
  transcriptId: string,
  clientSpeaker: string
): Promise<{ error?: string }> {
  const supabase = await requireOperator()
  if (!supabase) return { error: 'You are not signed in as an operator.' }

  if (!Id.safeParse(clientId).success || !Id.safeParse(transcriptId).success) {
    return { error: 'That transcript could not be found.' }
  }

  const { data: transcript } = await supabase
    .from('transcripts')
    .select('id, content, processed_at')
    .eq('id', transcriptId)
    .eq('client_id', clientId)
    .maybeSingle()

  if (!transcript) return { error: 'That transcript could not be found.' }
  if (transcript.processed_at) return { error: 'This transcript is already processed.' }

  // The same matcher the upload route uses, for the same reason. An exact
  // comparison here was stricter than the one at upload, so a label the route
  // accepted could be refused on retry - and `matched` is the transcript's
  // own spelling, which is what the verbatim filter has to be given.
  const labels = speakerLabelsIn(transcript.content)
  const matched = matchSpeaker(labels, clientSpeaker)

  if (!matched) {
    return {
      error: `"${clientSpeaker}" is not a speaker in this transcript. Speakers found: ${labels.join(', ')}.`,
    }
  }

  try {
    await processTranscript(supabase, {
      transcriptId,
      clientId,
      clientSpeaker: matched,
      content: transcript.content,
    })
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Processing failed. Try again.' }
  }

  revalidatePath(`/c/${clientId}/interview`)
  return {}
}
