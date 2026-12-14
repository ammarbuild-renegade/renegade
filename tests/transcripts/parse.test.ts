import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseVtt } from '../../lib/transcripts/parse'

const fixture = readFileSync(new URL('../fixtures/interview.vtt', import.meta.url), 'utf8')
const expectedParse = readFileSync(
  new URL('../fixtures/interview-cleaned.txt', import.meta.url),
  'utf8'
)
  .split(/\r?\n/)
  .filter((line) => !line.startsWith('#'))
  .join('\n')
  .trim()

describe('parseVtt', () => {
  it('matches the expected clean text for the anonymized 59-cue interview', () => {
    expect(parseVtt(fixture)).toBe(expectedParse)
  })

  it('normalizes Windows line endings and strips formatting tags but keeps text', () => {
    const raw =
      'WEBVTT\r\n\r\n1\r\n00:00:00.000 --> 00:00:02.000\r\n' +
      '<v Client><c.highlight>Keep this</c> <b>word</b>.</v>\r\n'

    expect(parseVtt(raw)).toBe('Client: Keep this word.')
  })

  it('preserves the literal timestamp separator when it appears in cue text', () => {
    const raw =
      'WEBVTT\n\n1\n00:00:00.000 --> 00:00:02.000\n' +
      '<v Client>The literal --> marker is part of this sentence.\n'

    expect(parseVtt(raw)).toBe('Client: The literal --> marker is part of this sentence.')
  })

  it('accepts spaces and tabs around the timestamp separator', () => {
    const raw = 'WEBVTT\n\n00:00:01.000\t-->\t00:00:02.000\n<v Client>Hello there.\n'

    expect(parseVtt(raw)).toBe('Client: Hello there.')
  })

  it('recognizes a speaker label with no space after the colon', () => {
    const raw = 'WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nMorgan Reyes:Hello there.\n'

    expect(parseVtt(raw)).toBe('Morgan Reyes: Hello there.')
  })

  it('returns an empty string when there are no timed cues', () => {
    expect(parseVtt('WEBVTT\n\nNo cue timestamps here.')).toBe('')
  })
})
