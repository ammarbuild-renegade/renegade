import { z } from 'zod'
import type { SupabaseClient } from '@supabase/supabase-js'
import { generateStructured, type Provider } from '@/lib/ai/provider'
import { loadPrompt } from '@/lib/brand/generate'
import { createClient } from '@/lib/supabase/server'
import { fetchInterviews } from './interviews'

/**
 * Proposing what to write next, from what the client has already said.
 *
 * Choosing a pillar and then picking vault items by hand is the slowest part
 * of making a post, and it is work the material can mostly do for itself: the
 * pillars already exist, the vault already says what the client has positions
 * about, and the interview says which of those they can actually defend.
 *
 * This proposes; it writes nothing. Each idea comes back as an argument, one
 * pillar, and the vault items behind it - exactly the arguments `writePost`
 * already takes. Generation is a separate call per idea, so a bad idea can be
 * dropped before it costs anything.
 */

/** Same reasoning as EXTRACTION_PROVIDER in lib/vault/extract.ts. */
const IDEAS_PROVIDER: Provider = process.env.BRAND_PROVIDER === 'claude' ? 'claude' : 'openai'

/**
 * The model answers with positions in the lists it was given, not with ids.
 *
 * A uuid in a model's output is a uuid it may have altered by one character,
 * and the failure then looks like a missing row rather than a bad answer.
 * Numbers are checked against a length and mapped here, where an out-of-range
 * answer is visibly the model's mistake.
 */
const Idea = z.object({
  angle: z.string().trim().min(1).max(800),
  rationale: z.string().trim().min(1).max(1000),
  pillar: z.number().int().positive(),
  items: z.array(z.number().int().positive()).min(1),
})

/**
 * The envelope, or a bare array.
 *
 * The prompt asks for `{ ideas: [...] }` and the model returned a plain array
 * anyway on the first live run. Both are unambiguous here, and a demo that
 * fails on which of two obvious shapes arrived is a worse trade than four
 * lines of tolerance.
 */
const Ideas = z
  .union([z.object({ ideas: z.array(Idea) }), z.array(Idea)])
  .transform((v) => (Array.isArray(v) ? { ideas: v } : v))

export type ProposedIdea = {
  angle: string
  rationale: string
  pillarId: string
  pillarName: string
  r3Objective: string
  povIds: string[]
}

/** Reasoning tokens count toward this. Four ideas with a rationale each is a
 *  small output; the thinking behind choosing them is not. */
const MAX_TOKENS = 8000

/**
 * The default the screen asks for.
 *
 * Three to four, not the eight this could produce. A demo that returns eight
 * posts is a scroll; three strong ones the operator actually sends is the
 * product working. Fewer also means a shorter wait and less spend on drafts
 * nobody keeps.
 */
export const DEFAULT_IDEA_COUNT = 4

export async function proposeIdeas({
  clientId,
  count = DEFAULT_IDEA_COUNT,
  db,
}: {
  clientId: string
  count?: number
  /** Injectable for the same reason as writePost's: `cookies` throws outside
   *  a request scope, so a script could not reach this otherwise. */
  db?: SupabaseClient
}): Promise<ProposedIdea[]> {
  const supabase = db ?? (await createClient())

  const [{ data: pillars }, { data: items }, { data: card }, { data: blueprint }, { data: posts }] =
    await Promise.all([
      supabase
        .from('pillars')
        .select('id, name, description, r3_objective, evidence')
        .eq('client_id', clientId)
        .order('created_at'),
      supabase
        .from('pov_items')
        .select('id, content, quote, category, transcript_id')
        .eq('client_id', clientId)
        .order('created_at'),
      supabase
        .from('voice_cards')
        .select('banned_structures')
        .eq('client_id', clientId)
        .maybeSingle(),
      supabase
        .from('blueprints')
        .select('positioning, audience')
        .eq('client_id', clientId)
        .maybeSingle(),
      supabase.from('posts').select('content').eq('client_id', clientId).order('created_at'),
    ])

  if (!pillars?.length) {
    throw new Error('This client has no content pillars yet. Generate them first.')
  }
  if (!items?.length) {
    throw new Error('The Knowledge Vault is empty. Upload an interview first.')
  }

  const interviews = await fetchInterviews(supabase, clientId)

  const input = {
    HOW_MANY: count,
    PILLARS: pillars.map((p, i) => ({
      n: i + 1,
      name: p.name,
      description: p.description,
      r3_objective: p.r3_objective,
      evidence: p.evidence,
    })),
    VAULT_ITEMS: items.map((it, i) => ({
      n: i + 1,
      text: it.content,
      quote: it.quote,
      category: it.category,
    })),
    INTERVIEW_TRANSCRIPTS_FOR_CONTEXT_ONLY: interviews,
    BLUEPRINT: blueprint ?? null,
    BANNED_STRUCTURES: card?.banned_structures ?? [],
    // The opening of each existing post, which is enough to recognise an
    // argument already made. Posts carry no stored "angle" to compare against,
    // and inventing a column for one would mean a migration for a string the
    // model only ever reads.
    ALREADY_PROPOSED: (posts ?? []).map((p) => (p.content ?? '').slice(0, 300)),
  }

  const system = await loadPrompt('post-ideas')
  const { data } = await generateStructured(
    IDEAS_PROVIDER,
    {
      system,
      prompt: JSON.stringify(input, null, 2),
      // Judging which arguments a transcript can actually carry, and which two
      // are the same argument wearing different openings. Both reward depth.
      effort: 'high',
      maxTokens: MAX_TOKENS,
    },
    Ideas
  )

  // Out-of-range positions are dropped rather than clamped. Clamping turns a
  // model that miscounted into a post written from the wrong material, which
  // is the one outcome here that is worse than returning fewer ideas.
  const resolved: ProposedIdea[] = []
  for (const idea of data.ideas) {
    const pillar = pillars[idea.pillar - 1]
    if (!pillar) {
      console.log('[ideas] dropped: pillar', idea.pillar, 'of', pillars.length)
      continue
    }

    const povIds = [...new Set(idea.items)]
      .map((n) => items[n - 1]?.id)
      .filter((id): id is string => Boolean(id))

    if (povIds.length === 0) {
      console.log('[ideas] dropped: no valid vault items in', idea.items)
      continue
    }

    resolved.push({
      angle: idea.angle,
      rationale: idea.rationale,
      pillarId: pillar.id,
      pillarName: pillar.name,
      r3Objective: pillar.r3_objective,
      povIds,
    })
  }

  return resolved.slice(0, count)
}
