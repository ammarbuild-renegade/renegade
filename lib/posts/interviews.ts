import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Fetching the interviews that go into a prompt as substance.
 *
 * Two callers want this and want it the same way: the post writer, for the
 * transcripts behind the items it was given, and the idea proposer, for
 * everything the client has said. The budget and the ordering are the part
 * worth keeping in one place - two copies of "newest first until the budget
 * runs out" would drift, and the drift would be invisible until a post came
 * back written from the wrong half of a long interview.
 */

export type Interview = { filename: string; content: string }

/**
 * One interview is a few thousand words and nowhere near any limit. A client
 * with years of them is a different matter, and sending a request too large to
 * answer is a worse failure than writing from the most recent conversations.
 */
const BUDGET_CHARS = 400_000

/**
 * Newest first, up to the budget.
 *
 * `transcriptIds` narrows to specific interviews; omitting it takes all of the
 * client's. Always scoped by `client_id` as well, even when ids are given -
 * every query in this project runs client-scoped, and an id is not a
 * permission.
 */
export async function fetchInterviews(
  supabase: SupabaseClient,
  clientId: string,
  transcriptIds?: string[]
): Promise<Interview[]> {
  if (transcriptIds && transcriptIds.length === 0) return []

  let query = supabase
    .from('transcripts')
    .select('filename, content, created_at')
    .eq('client_id', clientId)
    .order('created_at', { ascending: false })

  if (transcriptIds) query = query.in('id', transcriptIds)

  const { data: rows } = await query

  const interviews: Interview[] = []
  let used = 0
  for (const t of rows ?? []) {
    if (used + t.content.length > BUDGET_CHARS) {
      // Logged rather than swallowed: a post or an idea produced without the
      // interview it claims to rest on is worth knowing about.
      console.log('[posts] interview budget reached, omitting', t.filename)
      continue
    }
    used += t.content.length
    interviews.push({ filename: t.filename, content: t.content })
  }
  return interviews
}
