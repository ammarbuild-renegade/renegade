/**
 * The sixth voice dimension - the only one that asks a model anything.
 *
 * lib/scoring/voice.ts is deliberately free of database and model calls, which
 * is what makes its five dimensions testable without a network. This module is
 * the other half: it takes the same plain values, makes one provider call, and
 * returns a Dimension in exactly the shape composite() already accepts.
 *
 * The five computed weights sum to 0.75. The remaining 0.25 is this one's, and
 * it was left free deliberately - see docs/PHASE-6-BUILD.md section 1.
 */

import { z } from 'zod'
import { generateStructured } from '@/lib/ai/provider'
import { loadPrompt } from '@/lib/brand/generate'
import { scorerFor, type Dimension } from '@/lib/scoring/voice'

/**
 * The weight the five computed dimensions leave free.
 *
 * Exported so the arithmetic is assertable: a test adds this to the five and
 * expects 1. Changing it without changing the five is how a composite starts
 * quietly summing to something other than one.
 */
export const MODEL_DIMENSION_WEIGHT = 0.25

export const DIMENSION_NAME = 'voice-judgement'

/**
 * A gold set below this cannot carry a style signal on its own, so the model
 * is judging mostly against the sketch. Lower than GOLD_SET_MINIMUM on
 * purpose: the computed dimensions need a distribution and go notApplicable at
 * five, but a model can still say something useful from two real posts.
 */
const SKETCH_ONLY_BELOW = 2

export const ModelRubric = z.object({
  score: z.number().min(0).max(1),
  evidence: z.string().min(1).max(600),
})

export type ModelRubric = z.infer<typeof ModelRubric>

/** The dimension, plus the model id the row has to record. */
export type ScoredDimension = { dimension: Dimension; model: string }

export type ModelDimensionInput = {
  post: string
  /** The Voice Card's prose sketch. Never the banned list - that is computed. */
  voiceSketch: string
  /** The client's own posts. Reference posts must never reach this. */
  goldSet: string[]
  /** Which model wrote the draft, so the other one judges it. */
  writtenBy: 'claude' | 'openai' | null
}

/**
 * Judges one post against the client's voice and returns the sixth dimension.
 *
 * Throws if the model returns a shape we did not ask for - generateStructured
 * validates before this function sees anything. The caller decides what a
 * failure means; this function does not invent a score to paper over one,
 * because a fabricated 0.5 is indistinguishable from a real one once stored.
 */
export async function scoreModelDimension({
  post,
  voiceSketch,
  goldSet,
  writtenBy,
}: ModelDimensionInput): Promise<ScoredDimension> {
  // The cross-model rule, from CLAUDE.md and prompts/voice-score.md. One
  // function with one test, rather than an `if` here that someone inverts.
  const provider = scorerFor(writtenBy)

  const system = await loadPrompt('voice-score')

  const sketchOnly = goldSet.length < SKETCH_ONLY_BELOW

  const { data, meta } = await generateStructured(
    provider,
    {
      system,
      prompt: JSON.stringify(
        {
          POST_CONTENT: post,
          VOICE_SKETCH: voiceSketch,
          GOLD_SET: goldSet,
        },
        null,
        2
      ),
      // A judgement with two sentences of evidence does not need deep
      // thinking, and this runs twice per generated post.
      effort: 'low',
      maxTokens: 1000,
    },
    ModelRubric
  )

  const dimension: Dimension = {
    name: DIMENSION_NAME,
    score: data.score,
    weight: MODEL_DIMENSION_WEIGHT,
    method: 'model',
    evidence: sketchOnly
      ? `${data.evidence} (Judged against the voice sketch; the gold set has ${goldSet.length} post${goldSet.length === 1 ? '' : 's'}.)`
      : data.evidence,
  }

  // meta.model is the provider's own model id, which voice_scores.scoring_model
  // requires and scorerFor cannot supply: scorerFor names the provider, not
  // the version that actually judged. Returned rather than logged so the row
  // records which model produced the score and the cross-model rule can be
  // audited after the fact rather than trusted.
  return { dimension, model: meta.model }
}
