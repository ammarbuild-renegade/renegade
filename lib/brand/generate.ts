import { readFile } from 'node:fs/promises'
import path from 'node:path'
import type { ZodType } from 'zod'
import { generateStructured, type Provider } from '@/lib/ai/provider'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'

/**
 * Which model runs the Brand Brain prompts. Configuration, not code.
 *
 * CLAUDE.md routes structured extraction to Claude and that remains the
 * intended setting. It is currently openai because the Anthropic account has
 * no credit. Set BRAND_PROVIDER=claude to put it back.
 *
 * There is a second switch, SCORING_PROVIDER, for the same reason on fit
 * scoring. Both exist only while Anthropic is dry and both should flip back
 * together.
 */
const BRAND_PROVIDER: Provider = process.env.BRAND_PROVIDER === 'claude' ? 'claude' : 'openai'

/** Prompts are files, never inlined. Rule 4 in CLAUDE.md. */
export async function loadPrompt(name: string) {
  return readFile(path.join(process.cwd(), 'prompts', `${name}.md`), 'utf8')
}

export type ClientMaterial = {
  questionnaire: string | null
  pastPosts: { id: string; content: string }[]
  referencePosts: { id: string; content: string }[]
}

/**
 * The material a Brand Brain prompt is allowed to see.
 *
 * Note what is kept apart. Past posts and reference posts are returned as
 * separate fields and must stay separate in the prompt: a reference post used
 * as a style example drifts the writing toward the admired creator, and the
 * Phase 6 voice score then measures the wrong thing. Silently.
 *
 * Documents with no text are dropped rather than passed through empty - a
 * post with no content teaches nothing and would waste a slot in the gold set.
 */
export async function gatherClientMaterial(
  clientId: string,
  /** Injectable for the same reason as writePost's: `cookies` throws outside a
   *  request scope, and the automatic path runs from a public onboarding route
   *  that has no operator session to borrow. */
  db?: SupabaseClient
): Promise<ClientMaterial> {
  const supabase = db ?? (await createClient())

  const { data: docs } = await supabase
    .from('source_documents')
    .select('id, type, content')
    .eq('client_id', clientId)
    .order('created_at')

  const withText = (t: string) =>
    (docs ?? [])
      .filter((d) => d.type === t && d.content && d.content.trim())
      .map((d) => ({ id: d.id, content: d.content as string }))

  // The newest questionnaire with something in it, not the first one found.
  //
  // A client can end up with more than one row: an empty "{}" is written when
  // a form is submitted with nothing filled in, and `.find()` on a list
  // ordered oldest-first would return exactly that. The prompt would then be
  // handed "{}" as the questionnaire, which is not empty enough to fail the
  // "no questionnaire and no past posts" guard - so generation proceeds
  // looking grounded while reading nothing. For a cold-start client, where
  // the questionnaire is the only real signal, that is the whole input lost
  // silently.
  const questionnaires = (docs ?? []).filter(
    (d) => d.type === 'questionnaire' && d.content?.trim() && d.content.trim() !== '{}'
  )

  return {
    questionnaire: questionnaires.at(-1)?.content ?? null,
    pastPosts: withText('past_post'),
    referencePosts: withText('reference_post'),
  }
}

/**
 * Loads a prompt, calls the model, validates the response, returns it.
 *
 * Writes nothing. The caller saves, so a failed call leaves no partial record
 * (rule 5). generateStructured throws on malformed JSON and on a response that
 * fails the schema, both before the caller runs.
 */
export async function generateFromPrompt<T>(
  promptName: string,
  input: unknown,
  schema: ZodType<T>
): Promise<T> {
  const system = await loadPrompt(promptName)

  const { data } = await generateStructured(
    BRAND_PROVIDER,
    {
      system,
      prompt: JSON.stringify(input, null, 2),
      // These outputs are read by a human and then edited, and they are
      // generated once per client rather than per post. Worth the depth.
      effort: 'high',
      // Reasoning tokens count toward this, they are not on top of it. At
      // 4000 the interview brief - the longest output here, fourteen
      // questions plus themes and gaps - spent the budget reasoning over
      // thirty-three posts and returned an empty body.
      maxTokens: 12000,
    },
    schema
  )

  return data
}

/** True when the client has too few of their own posts for a usable gold set. */
export function isColdStart(material: ClientMaterial) {
  return material.pastPosts.length < 5
}
