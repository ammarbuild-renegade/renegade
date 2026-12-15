import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { speakerLabelsIn } from '@/app/api/clients/[clientId]/transcripts/route'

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
