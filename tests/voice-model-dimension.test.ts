/**
 * The sixth voice dimension. Phase 6 section 1.
 *
 * tests/voice-scoring.test.ts covers the five computed dimensions without a
 * network. This file covers the one that needs one, so the provider call is
 * mocked and what gets asserted is everything around it: the cross-model rule,
 * the shape returned, the schema that guards the database, and the weight that
 * makes the six sum to one.
 */

import { describe, expect, it, vi, beforeEach } from 'vitest'

const { calls, nextResponse } = vi.hoisted(() => ({
  calls: [] as { provider: string; prompt: string; system: string }[],
  nextResponse: { value: { score: 0.8, evidence: 'Opens flat, as the gold set does.' } },
}))

vi.mock('@/lib/ai/provider', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/ai/provider')>()
  return {
    ...actual,
    generateStructured: async (
      provider: string,
      opts: { system: string; prompt: string },
      schema: { parse: (v: unknown) => unknown }
    ) => {
      calls.push({ provider, prompt: opts.prompt, system: opts.system })
      // The real schema still runs, so a malformed response fails here exactly
      // as it would in production rather than sliding through the mock.
      return { data: schema.parse(nextResponse.value), meta: { model: 'judge-model-1' } }
    },
  }
})

vi.mock('@/lib/brand/generate', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/brand/generate')>()
  return { ...actual, loadPrompt: async () => 'VOICE SCORE PROMPT' }
})

import {
  scoreModelDimension,
  MODEL_DIMENSION_WEIGHT,
  DIMENSION_NAME,
  ModelRubric,
} from '@/lib/scoring/voice-model'
import { computedDimensions, composite } from '@/lib/scoring/voice'

const goldSet = [
  'We lost the deal. Here is what I got wrong, and what I would do again.',
  'Most agencies sell process. Clients buy outcomes. Price accordingly.',
  'Three years in, the hardest part is still saying no to good-fit work.',
  'Hired slow this quarter. It cost us revenue and it was still correct.',
  'Our churn is 4%. That number is the only slide I would defend.',
]

const base = {
  post: 'We lost a deal last week. Here is the part I got wrong.',
  voiceSketch: 'Direct. Confident. Self-deprecates before he authority-flexes.',
  goldSet,
  writtenBy: 'claude' as const,
}

beforeEach(() => {
  calls.length = 0
  nextResponse.value = { score: 0.8, evidence: 'Opens flat, as the gold set does.' }
})

describe('the weight the computed five leave free', () => {
  it('completes the composite to exactly 1', () => {
    const five = computedDimensions({ post: base.post, goldSet })
    const sum = five.reduce((a, d) => a + d.weight, 0)

    expect(sum).toBeCloseTo(0.75, 10)
    expect(sum + MODEL_DIMENSION_WEIGHT).toBeCloseTo(1, 10)
  })
})

describe('the cross-model rule', () => {
  it('judges a Claude draft with OpenAI', async () => {
    await scoreModelDimension({ ...base, writtenBy: 'claude' })
    expect(calls[0].provider).toBe('openai')
  })

  it('judges an OpenAI draft with Claude', async () => {
    await scoreModelDimension({ ...base, writtenBy: 'openai' })
    expect(calls[0].provider).toBe('claude')
  })

  it('never lets a model judge its own draft, whichever wrote it', async () => {
    for (const writtenBy of ['claude', 'openai'] as const) {
      calls.length = 0
      await scoreModelDimension({ ...base, writtenBy })
      expect(calls[0].provider).not.toBe(writtenBy)
    }
  })
})

describe('the dimension it returns', () => {
  it('is shaped so composite() can use it unchanged', async () => {
    const { dimension: d } = await scoreModelDimension(base)

    expect(d.name).toBe(DIMENSION_NAME)
    expect(d.method).toBe('model')
    expect(d.weight).toBe(MODEL_DIMENSION_WEIGHT)
    expect(d.score).toBe(0.8)
    expect(d.notApplicable).toBeUndefined()
  })

  it('combines with the computed five into a composite in range', async () => {
    const six = [
      ...computedDimensions({ post: base.post, goldSet }),
      (await scoreModelDimension(base)).dimension,
    ]
    const c = composite(six)

    expect(c).toBeGreaterThanOrEqual(0)
    expect(c).toBeLessThanOrEqual(1)
  })

  it('sends the post, the sketch and the gold set to the model', async () => {
    await scoreModelDimension(base)
    const sent = JSON.parse(calls[0].prompt)

    expect(sent.POST_CONTENT).toBe(base.post)
    expect(sent.VOICE_SKETCH).toBe(base.voiceSketch)
    expect(sent.GOLD_SET).toEqual(goldSet)
  })

  it('returns the model id the row has to record, which scorerFor cannot supply', async () => {
    const { model } = await scoreModelDimension(base)
    expect(model).toBe('judge-model-1')
  })

  it('loads the prompt from the file rather than inlining it', async () => {
    await scoreModelDimension(base)
    expect(calls[0].system).toBe('VOICE SCORE PROMPT')
  })
})

describe('the schema that guards the database', () => {
  it('accepts a well-formed judgement', () => {
    expect(
      ModelRubric.safeParse({ score: 0.42, evidence: 'Hedges where the gold set asserts.' }).success
    ).toBe(true)
  })

  it('rejects a score above 1, which would push the composite past the check constraint', () => {
    expect(ModelRubric.safeParse({ score: 1.4, evidence: 'x' }).success).toBe(false)
  })

  it('rejects a negative score', () => {
    expect(ModelRubric.safeParse({ score: -0.1, evidence: 'x' }).success).toBe(false)
  })

  it('rejects empty evidence, because a number with no evidence cannot be defended', () => {
    expect(ModelRubric.safeParse({ score: 0.8, evidence: '' }).success).toBe(false)
  })

  it('rejects a missing evidence field entirely', () => {
    expect(ModelRubric.safeParse({ score: 0.8 }).success).toBe(false)
  })
})

describe('a malformed response', () => {
  it('throws rather than inventing a score', async () => {
    nextResponse.value = { score: 2, evidence: 'out of range' }
    await expect(scoreModelDimension(base)).rejects.toThrow()
  })

  it('throws rather than returning a dimension with no evidence', async () => {
    nextResponse.value = { score: 0.7, evidence: '' }
    await expect(scoreModelDimension(base)).rejects.toThrow()
  })
})

describe('a thin gold set', () => {
  it('says so in the evidence rather than scoring around it', async () => {
    const { dimension: d } = await scoreModelDimension({ ...base, goldSet: [] })
    expect(d.evidence).toContain('voice sketch')
    expect(d.evidence).toContain('0 posts')
  })

  it('counts one post in the singular', async () => {
    const { dimension: d } = await scoreModelDimension({ ...base, goldSet: [goldSet[0]] })
    expect(d.evidence).toContain('1 post.')
  })

  it('stays applicable, because a sketch still carries a signal', async () => {
    const { dimension: d } = await scoreModelDimension({ ...base, goldSet: [] })
    expect(d.notApplicable).toBeUndefined()
    expect(d.weight).toBe(MODEL_DIMENSION_WEIGHT)
  })

  it('adds no note when the gold set is real', async () => {
    const { dimension: d } = await scoreModelDimension(base)
    expect(d.evidence).toBe('Opens flat, as the gold set does.')
  })
})
