import type { SupabaseClient } from '@supabase/supabase-js'
import { embed } from '@/lib/embeddings/embed'
import { createClient } from '@/lib/supabase/server'

/**
 * Retrieval. The one place RAG is used in FYP-1 — the post writer.
 *
 * Two halves, and they are gathered differently on purpose:
 *
 * The **gold set** is read straight from `voice_cards.gold_set_ids`. It is
 * the operator's deliberate choice of the five to eight most characteristic
 * posts, and it goes in every generation unchanged. Retrieving it by
 * similarity instead would quietly replace a human judgement with a cosine
 * distance, and the operator would have no way to tell that had happened.
 *
 * The **similar posts** are the topical half: two or three past posts matched
 * to what this one is about. Writing about pricing goes better with the last
 * thing they wrote about pricing in front of the model.
 *
 * Everything else in the system is a lookup by id. If a second similarity
 * search appears somewhere, that is a scope question, not an implementation
 * one — see CLAUDE.md.
 */

export type StyleExamples = {
  goldSet: { id: string; content: string }[]
  similar: { id: string; content: string; similarity: number }[]
  /** No gold set means voice direction, not voice matching. Say so on screen. */
  coldStart: boolean
}

const SIMILAR_WANTED = 3

export async function retrieveStyleExamples(
  clientId: string,
  topic: string,
  // Same reasoning as storeDocument: left on the default generics so the
  // operator's @supabase/ssr client and the service-role client from
  // supabase-js both fit. Omitted, it builds the request-scoped one, which is
  // what every screen wants; passed, this is callable from a script or a
  // background job, neither of which has a request to read cookies from.
  db?: SupabaseClient
): Promise<StyleExamples> {
  const supabase = db ?? (await createClient())

  const { data: card } = await supabase
    .from('voice_cards')
    .select('gold_set_ids')
    .eq('client_id', clientId)
    .maybeSingle()

  const goldSetIds: string[] = card?.gold_set_ids ?? []

  // Fetched with the type filter still applied. The page-level guard added in
  // Phase 3 drops stray ids from what the editor shows, but a saved card can
  // still hold an id that has since been retyped to reference_post - and a
  // reference post reaching the writer is the silent failure this whole rule
  // exists to prevent. Cheap to check here, so check here too.
  const { data: goldRows } = goldSetIds.length
    ? await supabase
        .from('source_documents')
        .select('id, content')
        .eq('client_id', clientId)
        .eq('type', 'past_post')
        .in('id', goldSetIds)
    : { data: [] }

  // Back into the operator's saved order. `.in()` returns rows in whatever
  // order the planner likes, and the gold set's order is the operator's
  // ranking of how characteristic each post is.
  const byId = new Map((goldRows ?? []).map((r) => [r.id, r.content ?? '']))
  const goldSet = goldSetIds
    .filter((id) => byId.has(id) && byId.get(id)!.trim())
    .map((id) => ({ id, content: byId.get(id)! }))

  // Ask for extra, because the gold set is the most characteristic writing the
  // client has and is therefore the most likely thing similarity returns. Drop
  // the overlap, then take what is wanted — without this the writer gets the
  // same post twice and loses the topical match it asked for.
  //
  // Annotated rather than inferred. lib/supabase/server.ts builds its client
  // without the generated Database generic, so rpc() comes back as `any` and
  // every field below would be unchecked. The shape here is the function's
  // RETURNS clause in migration 0006 - if one changes, change both.
  const { data: matches, error } = (await supabase.rpc('match_past_posts', {
    p_client_id: clientId,
    p_embedding: JSON.stringify(await embed(topic)),
    p_limit: SIMILAR_WANTED + goldSet.length,
  })) as {
    data: { id: string; content: string | null; similarity: number }[] | null
    error: { message: string } | null
  }

  // An empty result is not an error. A cold-start client has nothing embedded,
  // and the writer must still run on the gold set alone rather than failing.
  if (error) {
    console.error('[retrieve] match_past_posts failed, continuing on the gold set', error)
  }

  const inGoldSet = new Set(goldSet.map((g) => g.id))
  const similar = (matches ?? [])
    .filter((m) => !inGoldSet.has(m.id) && m.content?.trim())
    .slice(0, SIMILAR_WANTED)
    .map((m) => ({ id: m.id, content: m.content as string, similarity: m.similarity }))

  return { goldSet, similar, coldStart: goldSet.length < 5 }
}
