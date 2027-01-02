import { z } from 'zod'
import type { SupabaseClient } from '@supabase/supabase-js'
import { after } from 'next/server'
import { scoreAndPersist } from '@/lib/scoring/persist'
import { generateStructured, isConfigured, type Provider } from '@/lib/ai/provider'
import { loadPrompt } from '@/lib/brand/generate'
import { createClient } from '@/lib/supabase/server'
import { fetchInterviews } from './interviews'
import { retrieveStyleExamples } from './retrieve'

/**
 * The post writer. Section 6 of the Phase 4 guide.
 *
 * Both providers run on the same input and the operator picks between the two
 * drafts. CLAUDE.md routes drafting to both and asks for the selection to be
 * logged, because which model an experienced editor keeps is a measured
 * result for the final report rather than a feature of the product.
 */

const PostDraft = z.object({ content: z.string().trim().min(1).max(8000) })

/**
 * 80 to 350 words.
 *
 * The real band the operator writes in. Validated here rather than left to
 * the prompt because a 600-word post is not a style disagreement - it is a
 * different format, and LinkedIn truncates it.
 */
const MIN_WORDS = 80
const MAX_WORDS = 350

export const countWords = (s: string) => s.trim().split(/\s+/).filter(Boolean).length

export type Draft = {
  provider: Provider
  model: string
  content: string
  words: number
  /** True when the first attempt missed the band and a second was requested. */
  retried: boolean
}

export type WriteResult = {
  postId: string
  drafts: Draft[]
  /** Providers that produced nothing, and why. Shown so the operator knows. */
  failed: { provider: Provider; reason: string }[]
  coldStart: boolean
  sourceCount: number
}

async function draftFrom(provider: Provider, system: string, prompt: string): Promise<Draft> {
  const call = () =>
    generateStructured(provider, { system, prompt, effort: 'high', maxTokens: 4000 }, PostDraft)

  const first = await call()
  const words = countWords(first.data.content)
  if (words >= MIN_WORDS && words <= MAX_WORDS) {
    return { provider, model: first.meta.model, content: first.data.content, words, retried: false }
  }

  // One retry, with the miss named. Asking again with the same prompt tends to
  // produce the same length; saying which way it was wrong is what changes the
  // outcome. Only once - a second failure is a prompt problem and the operator
  // should see the over-long draft rather than wait while it is attempted
  // again at the same cost.
  const second = await generateStructured(
    provider,
    {
      system,
      prompt:
        prompt +
        `\n\nYour previous attempt was ${words} words, outside the required ${MIN_WORDS}-${MAX_WORDS} band. ` +
        `Write it again ${words > MAX_WORDS ? 'shorter' : 'longer'}, keeping every other rule.`,
      effort: 'high',
      maxTokens: 4000,
    },
    PostDraft
  )

  return {
    provider,
    model: second.meta.model,
    content: second.data.content,
    words: countWords(second.data.content),
    retried: true,
  }
}

/**
 * Writes one post from one pillar and a chosen set of vault items.
 *
 * `povIds` is the operator's selection, not a similarity search. Only the
 * style half of this uses retrieval; the substance is chosen deliberately.
 */
export async function writePost({
  clientId,
  pillarId,
  povIds,
  intoPostId,
  db,
}: {
  clientId: string
  pillarId: string
  povIds: string[]
  /**
   * The Supabase client to use. Omitted, the request-scoped one is built here
   * and RLS applies as the signed-in operator, which is what the screen wants.
   *
   * It is injectable because `cookies` throws outside a request scope, so
   * until this existed the post writer could not be reached from a script at
   * all - which left sections 6 and 7 with no caller and steps 4 to 8 of the
   * end-to-end check unrunnable while the screen was unbuilt.
   */
  /**
   * Write the drafts onto a post that already exists, instead of creating one.
   *
   * This is regenerate. It deliberately does not touch the post's `content`:
   * the operator picks one of the new drafts through chooseDraft, which is
   * what copies text onto the post. Overwriting here would throw away an
   * edit they had already made to the draft they chose last time, in the
   * middle of an action that is supposed to give them more options rather
   * than fewer.
   */
  intoPostId?: string
  db?: SupabaseClient
}): Promise<WriteResult> {
  const supabase = db ?? (await createClient())

  const [{ data: card }, { data: pillar }, { data: povItems }] = await Promise.all([
    supabase
      .from('voice_cards')
      .select('sketch, banned_structures, post_length_pref, emoji_policy')
      .eq('client_id', clientId)
      .maybeSingle(),
    supabase.from('pillars').select('name, description, r3_objective').eq('id', pillarId).single(),
    supabase
      .from('pov_items')
      .select('id, content, quote, category, transcript_id')
      .eq('client_id', clientId)
      .in('id', povIds),
  ])

  if (!card) throw new Error('This client has no Voice Card yet. Generate one first.')
  if (!pillar) throw new Error('That pillar no longer exists.')

  const sources = povItems ?? []
  if (sources.length === 0) {
    throw new Error('A post needs at least one vault item to be written from.')
  }

  // The conversation the chosen items came from, in full.
  //
  // A vault item is one or two sentences and a quote. That is enough to pick a
  // topic and nowhere near enough to write a post about it: the writer was
  // restating the quote and then padding, because the material genuinely was
  // not there. The transcript is where the rest of it lives - what led up to
  // the point, the aside that makes it concrete, the way they talked
  // themselves into the conclusion.
  //
  // Direct lookup by id, not similarity search. `CLAUDE.md` puts retrieval in
  // exactly one place in FYP-1 and this is not it; the item already knows which
  // transcript it came from, so there is nothing to search for.
  const transcriptIds = [...new Set(sources.map((i) => i.transcript_id).filter(Boolean))]
  const interviews = await fetchInterviews(supabase, clientId, transcriptIds)

  // The topic for retrieval is the pillar plus what the chosen items are
  // about - not the pillar alone. Two posts under the same pillar should pull
  // different past posts if they are about different things.
  //
  // The interviews are deliberately not part of this. They are substance; this
  // picks style examples, and a topic widened by thousands of words of speech
  // stops discriminating between past posts.
  const topic = [pillar.name, pillar.description, ...sources.map((s) => s.content)].join('\n')
  const style = await retrieveStyleExamples(clientId, topic, supabase)

  // Labelled, and in two separate blocks. A prompt that merges them into one
  // "context" section produces posts that take phrasing from the vault and
  // facts from the gold set - both halves wrong at once, and very hard to see.
  const input = {
    VOICE_CARD: {
      sketch: card.sketch,
      banned_structures: card.banned_structures,
      post_length_pref: card.post_length_pref,
      emoji_policy: card.emoji_policy,
    },
    PILLAR: pillar,
    GOLD_SET: style.goldSet.map((g) => g.content),
    SIMILAR_POSTS: style.similar.map((s) => s.content),
    POV_ITEMS: sources.map((s) => ({ text: s.content, quote: s.quote, category: s.category })),

    // Substance, never style. Spoken language is repetitive and unstructured,
    // and a model handed a transcript next to a writing task drifts toward
    // imitating it. The prompt says so in as many words; the key name says it
    // again here so the two cannot fall out of step.
    INTERVIEW_TRANSCRIPTS_FOR_CONTEXT_ONLY: interviews,
  }

  const system = await loadPrompt('post-writer')
  const prompt = JSON.stringify(input, null, 2)

  // allSettled, not all. One provider out of credit must leave the operator
  // with one draft rather than none - and that is not hypothetical, the
  // Anthropic account ran dry mid-Phase-2 and fit scoring moved to OpenAI.
  const providers: Provider[] = (['claude', 'openai'] as const).filter(isConfigured)
  const settled = await Promise.allSettled(providers.map((p) => draftFrom(p, system, prompt)))

  const drafts: Draft[] = []
  const failed: { provider: Provider; reason: string }[] = []

  providers.forEach((provider, i) => {
    const r = settled[i]
    if (r.status === 'fulfilled') drafts.push(r.value)
    else failed.push({ provider, reason: r.reason?.message ?? String(r.reason) })
  })

  for (const p of (['claude', 'openai'] as const).filter((p) => !isConfigured(p))) {
    failed.push({ provider: p, reason: 'No API key configured for this provider.' })
  }

  // Both failed: write nothing at all. Rule 5 - a failed AI call leaves no
  // partial record, and a posts row with no drafts under it is exactly that.
  if (drafts.length === 0) {
    throw new Error(
      `Neither provider produced a draft. ${failed.map((f) => `${f.provider}: ${f.reason}`).join(' | ')}`
    )
  }

  // The post carries the first draft's content until the operator chooses.
  // Something has to be in `content` - it is not null - and leaving it empty
  // would make an unchosen post look like a failed one on every other screen.
  //
  // Regenerating skips all of that: the row is there, its content belongs to
  // the operator, and only the drafts underneath it are new.
  let post: { id: string }
  if (intoPostId) {
    const { data: existing } = await supabase
      .from('posts')
      .select('id, status')
      .eq('id', intoPostId)
      .eq('client_id', clientId)
      .maybeSingle()

    if (!existing) throw new Error('That post no longer exists.')

    // Checked again here, not only in the action that called in. By the time
    // two providers have answered, a post that was a draft when the operator
    // clicked may have been sent for review in another tab - and adding drafts
    // under a post a client is reading is how approved text stops being the
    // text that was approved.
    if (existing.status !== 'draft') {
      throw new Error(`This post is ${existing.status}, so it can no longer be regenerated.`)
    }
    post = { id: existing.id }
  } else {
    const { data: created, error: postError } = await supabase
      .from('posts')
      .insert({
        client_id: clientId,
        pillar_id: pillarId,
        content: drafts[0].content,
        status: 'draft',
      })
      .select('id')
      .single()

    if (postError || !created) throw new Error(`Could not save the post: ${postError?.message}`)
    post = created
  }

  const { data: savedDrafts, error: draftsError } = await supabase
    .from('post_drafts')
    .insert(
      drafts.map((d) => ({
        client_id: clientId,
        post_id: post.id,
        provider: d.provider,
        model: d.model,
        content: d.content,
        chosen: false,
      }))
    )
    .select('id, provider, content')
  if (draftsError || !savedDrafts) {
    throw new Error(`Could not save the drafts: ${draftsError?.message}`)
  }

  // Written from what went into the prompt, never from what the model says it
  // used. The model does not know which items it leaned on and will answer
  // the question anyway. The prompt input is the fact.
  // upsert, because regenerating writes the same pairs again and the primary
  // key is (post_id, pov_id). The rows are already right; re-recording them
  // must not be what fails the call.
  const { error: sourcesError } = await supabase.from('post_sources').upsert(
    sources.map((s) => ({ post_id: post.id, pov_id: s.id, client_id: clientId })),
    { onConflict: 'post_id,pov_id', ignoreDuplicates: true }
  )
  if (sourcesError) throw new Error(`Could not record the sources: ${sourcesError.message}`)
  // Phase 6 section 3: score both drafts, in the background.
  //
  // Both, not only the one the operator picks. `chosen` is the selection log,
  // and the report compares it against the scores: did the operator pick the
  // higher-scoring draft? Scoring only the chosen one leaves nothing to
  // compare against.
  //
  // after(), because the operator is waiting on their drafts, not on a grade.
  // And each score is caught on its own: a failed grading call must never
  // cost the operator two good drafts. No score row is written on failure -
  // that part is scoreAndPersist's rule, and it already enforces it.
  after(async () => {
    await Promise.all(
      savedDrafts.map(async (draft) => {
        try {
          await scoreAndPersist({
            postId: post.id,
            clientId,
            draftId: draft.id,
            text: draft.content,
            writtenBy: draft.provider === 'claude' ? 'claude' : 'openai',
            db: supabase,
          })
        } catch (error) {
          console.error(`Voice scoring failed for draft ${draft.id} of post ${post.id}:`, error)
        }
      })
    )
  })
  return {
    postId: post.id,
    drafts,
    failed,
    coldStart: style.coldStart,
    sourceCount: sources.length,
  }
}

/**
 * Records the operator's choice.
 *
 * Copies the chosen draft onto the post so the rest of the product reads one
 * field, and leaves both draft rows in place - the one that was not chosen is
 * the measurement.
 */
export async function chooseDraft(postId: string, draftId: string, db?: SupabaseClient) {
  const supabase = db ?? (await createClient())

  const { data: draft, error } = await supabase
    .from('post_drafts')
    .select('content, client_id, post_id')
    .eq('id', draftId)
    .single()

  if (error || !draft) return { error: 'That draft no longer exists.' }
  if (draft.post_id !== postId) return { error: 'That draft belongs to a different post.' }

  await supabase.from('post_drafts').update({ chosen: false }).eq('post_id', postId)
  await supabase.from('post_drafts').update({ chosen: true }).eq('id', draftId)
  await supabase
    .from('posts')
    .update({ content: draft.content, edited_at: new Date().toISOString() })
    .eq('id', postId)

  return { ok: true }
}
