import { describe, it, expect } from 'vitest'
import { voiceCardReadiness, describeMissing } from '@/lib/brand/voice-card-readiness'

/**
 * The rule that decides when a Voice Card is worth generating.
 *
 * Both halves come from CLAUDE.md: the questionnaire carries the guardrails,
 * and a cold start client's card waits for the first interview rather than
 * being built from self-description.
 */
describe('voiceCardReadiness', () => {
  it('is ready once a client with five of their own posts has filled the questionnaire', () => {
    expect(
      voiceCardReadiness({
        hasQuestionnaire: true,
        pastPostCount: 5,
        hasProcessedTranscript: false,
      })
    ).toEqual({ ready: true, missing: [] })
  })

  it('waits for the questionnaire even when there are plenty of posts', () => {
    expect(
      voiceCardReadiness({
        hasQuestionnaire: false,
        pastPostCount: 30,
        hasProcessedTranscript: true,
      })
    ).toEqual({ ready: false, missing: ['questionnaire'] })
  })

  it('makes a cold start client wait for the interview', () => {
    expect(
      voiceCardReadiness({
        hasQuestionnaire: true,
        pastPostCount: 4,
        hasProcessedTranscript: false,
      })
    ).toEqual({ ready: false, missing: ['interview'] })
  })

  it('releases a cold start client once an interview has been processed', () => {
    expect(
      voiceCardReadiness({ hasQuestionnaire: true, pastPostCount: 0, hasProcessedTranscript: true })
    ).toEqual({ ready: true, missing: [] })
  })

  it('names both when a brand new client has neither', () => {
    const r = voiceCardReadiness({
      hasQuestionnaire: false,
      pastPostCount: 0,
      hasProcessedTranscript: false,
    })
    expect(r.ready).toBe(false)
    expect(r.missing).toEqual(['questionnaire', 'interview'])
  })

  it('treats four posts as cold start and five as not — the boundary, not near it', () => {
    const at = (n: number) =>
      voiceCardReadiness({
        hasQuestionnaire: true,
        pastPostCount: n,
        hasProcessedTranscript: false,
      }).ready
    expect(at(4)).toBe(false)
    expect(at(5)).toBe(true)
  })
})

describe('describeMissing', () => {
  it('says what to upload, not which enum member is absent', () => {
    const [text] = describeMissing(['questionnaire'])
    expect(text).toContain('questionnaire')
    expect(text).not.toContain("questionnaire'")
  })

  it('returns one line per missing item', () => {
    expect(describeMissing(['questionnaire', 'interview'])).toHaveLength(2)
  })
})
