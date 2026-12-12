import { z } from 'zod'
import { generateStructured, isConfigured, type Provider } from '@/lib/ai/provider'
import { loadPrompt } from '@/lib/brand/generate'
import { createClient } from '@/lib/supabase/server'

/**
 * Hook generation. Section 7 of the Phase 4 guide.
 *
 * Three to five alternative opening lines for a post that is already
 * finished. Generated as options rather than written into the post, because
 * the hook is the one thing the client may edit in Phase 5: the operator
 * picks one, the client adjusts the wording, and neither action should
 * require regenerating anything.
 *
 * Nothing is saved here. The caller writes `posts.hook` once the operator has
 * chosen, so a rejected set of hooks leaves no trace.
 */

const Hooks = z.object({ hooks: z.array(z.string().trim().min(1).max(300)).min(1).max(5) })

export type HookSet = { provider: Provider; model: string; hooks: string[] }

export async function generateHooks(postId: string): Promise<HookSet> {
  const supabase = await createClient()

  const { data: post, error } = await supabase
    .from('posts')
    .select('content, client_id')
    .eq('id', postId)
    .single()

  if (error || !post) throw new Error('That post no longer exists.')

  const { data: card } = await supabase
    .from('voice_cards')
    .select('sketch, banned_structures')
    .eq('client_id', post.client_id)
    .maybeSingle()

  if (!card) throw new Error('This client has no Voice Card, so there is nothing to match.')

  const system = await loadPrompt('hooks')
  const prompt = JSON.stringify(
    {
      POST_CONTENT: post.content,
      VOICE_CARD: { sketch: card.sketch, banned_structures: card.banned_structures },
    },
    null,
    2
  )

  // One provider, unlike the post writer. There is nothing to compare here -
  // the operator picks between five hooks either way, and running both models
  // would hand them ten lines to choose from, which is a worse decision rather
  // than a better one.
  const provider: Provider = isConfigured('claude') ? 'claude' : 'openai'

  const { data, meta } = await generateStructured(
    provider,
    { system, prompt, effort: 'medium', maxTokens: 2000 },
    Hooks
  )

  // Opening lines, so a line break means the model wrote a paragraph and
  // called it a hook. Take the first line rather than rejecting the whole set.
  const hooks = data.hooks.map((h) => h.split('\n')[0].trim()).filter(Boolean)

  return { provider, model: meta.model, hooks }
}

/** Saves the operator's chosen hook. Separate call - generation saves nothing. */
export async function setHook(postId: string, hook: string) {
  const supabase = await createClient()

  const trimmed = hook.trim()
  if (!trimmed) return { error: 'A hook cannot be empty.' }
  if (trimmed.length > 300) return { error: 'That is too long for an opening line.' }

  const { error } = await supabase
    .from('posts')
    .update({ hook: trimmed, edited_at: new Date().toISOString() })
    .eq('id', postId)

  if (error) return { error: 'Could not save the hook.' }
  return { ok: true }
}
