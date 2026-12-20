import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { defaultSpeakerFor, matchSpeaker, speakerLabelsIn } from '@/lib/transcripts/speakers'

const transcript = readFileSync(
  new URL('../fixtures/interview-cleaned.txt', import.meta.url),
  'utf8'
)
  .split(/\r?\n/)
  .filter((line) => !line.startsWith('#'))
  .join('\n')
  .trim()

/**
 * The upload route rejects a transcript whose chosen speaker is not actually a
 * label in the file. That check is only as good as this function, and the bug
 * it replaced - taking the label from `clients.name` - produced an empty vault
 * rather than an error, so the failure was invisible. These assert the list is
 * exactly what the filters will be matched against.
 */
describe('speakerLabelsIn', () => {
  it('finds both speakers in the anonymised interview, in speaking order', () => {
    expect(speakerLabelsIn(transcript)).toEqual(['Dana Whitfield', 'Morgan Reyes'])
  })

  it('does not report a label for a transcript with no speaker prefixes', () => {
    expect(speakerLabelsIn('Just some text.\n\nAnd a second paragraph.')).toEqual([])
  })

  it('reports each speaker once however many turns they take', () => {
    const text = 'Ana: one.\n\nBo: two.\n\nAna: three.\n\nAna: four.'
    expect(speakerLabelsIn(text)).toEqual(['Ana', 'Bo'])
  })

  it('ignores a colon inside a turn rather than reading it as a speaker', () => {
    const text = 'Ana: I told them: no.\n\nBo: Fair enough.'
    expect(speakerLabelsIn(text)).toEqual(['Ana', 'Bo'])
  })

  it('needs whitespace after the colon, so a time of day is not a speaker', () => {
    expect(speakerLabelsIn('The meeting was at 9:30 and ran long.')).toEqual([])
  })
})

/**
 * One matcher, because there used to be three answers to the same question:
 * the upload route compared case-insensitively, the retry action used an
 * exact `includes`, and the picker defaulted to whoever spoke first. The
 * third one is the reason these exist - in an interview the first speaker is
 * the operator, so the common case pre-selected the wrong person.
 */
describe('matchSpeaker', () => {
  const labels = ['Dana Whitfield', 'Morgan Reyes']

  it('matches the exact label and returns it', () => {
    expect(matchSpeaker(labels, 'Morgan Reyes')).toBe('Morgan Reyes')
  })

  it('ignores case and repeated whitespace', () => {
    expect(matchSpeaker(labels, 'morgan reyes')).toBe('Morgan Reyes')
    expect(matchSpeaker(labels, '  Morgan   Reyes  ')).toBe('Morgan Reyes')
  })

  it('returns the transcript spelling, not the caller spelling', () => {
    // The verbatim filter compares this against the transcript's own turns,
    // so handing back "morgan reyes" would scope the check to nobody.
    expect(matchSpeaker(labels, 'MORGAN REYES')).toBe('Morgan Reyes')
  })

  it('does not match a partial name or a decorated one', () => {
    // These are real differences, not spelling: a display name carrying a
    // pronoun or a company belongs to a picker, not to fuzzy matching.
    expect(matchSpeaker(labels, 'Morgan')).toBeNull()
    expect(matchSpeaker(labels, 'Morgan Reyes (she/her)')).toBeNull()
    expect(matchSpeaker(labels, 'Morgan Reyes - Northgate')).toBeNull()
  })

  it('returns null for nothing', () => {
    expect(matchSpeaker(labels, '')).toBeNull()
    expect(matchSpeaker(labels, '   ')).toBeNull()
    expect(matchSpeaker(labels, null)).toBeNull()
    expect(matchSpeaker([], 'Morgan Reyes')).toBeNull()
  })
})

describe('defaultSpeakerFor', () => {
  const labels = speakerLabelsIn(transcript)

  it('selects the client when their stored name matches a label', () => {
    expect(defaultSpeakerFor(labels, 'Morgan Reyes')).toBe('Morgan Reyes')
    expect(defaultSpeakerFor(labels, 'morgan reyes')).toBe('Morgan Reyes')
  })

  it('selects nothing rather than the first speaker, who is the operator', () => {
    // The regression this replaces. labels[0] is Dana Whitfield, who runs the
    // interview - so the old default scoped the verbatim check to the
    // interviewer and dropped every item attributed to the client.
    expect(labels[0]).toBe('Dana Whitfield')
    expect(defaultSpeakerFor(labels, 'Morgan')).toBeNull()
    expect(defaultSpeakerFor(labels, 'Kim Vaughan')).toBeNull()
    expect(defaultSpeakerFor(labels, null)).toBeNull()
  })
})
