/**
 * Convert WebVTT captions to readable speech while retaining who said each cue.
 * Consecutive cues from the same speaker are joined into one turn.
 */
export function parseVtt(raw: string): string {
  const lines = raw
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
  const cues: Array<{ speaker: string | null; text: string }> = []
  const isTimestampLine = (line: string) =>
    /^\s*(?:\d{2,}:)?\d{2}:\d{2}\.\d{3}[ \t]+-->[ \t]+(?:\d{2,}:)?\d{2}:\d{2}\.\d{3}(?:\s|$)/.test(
      line
    )

  for (let index = 0; index < lines.length; index += 1) {
    if (!isTimestampLine(lines[index])) continue

    const cueLines: string[] = []
    for (index += 1; index < lines.length; index += 1) {
      if (!lines[index].trim() || isTimestampLine(lines[index])) {
        index -= 1
        break
      }
      cueLines.push(lines[index])
    }

    if (cueLines.length === 0) continue

    let speaker: string | null = null
    const firstLine = cueLines[0].trim()
    const voiceTag = firstLine.match(/^<v(?:\.[^\s>]+)?\s+([^>]+)>/i)
    if (voiceTag) {
      speaker = voiceTag[1].trim()
      cueLines[0] = firstLine.slice(voiceTag[0].length)
    } else {
      const speakerPrefix = firstLine.match(/^([A-Z][^:\r\n]{0,79}):\s*/)
      if (speakerPrefix) {
        speaker = speakerPrefix[1].trim()
        cueLines[0] = firstLine.slice(speakerPrefix[0].length)
      }
    }

    const text = cueLines
      .join(' ')
      .replace(/<[^>]*>/g, '')
      .replace(/\s+/g, ' ')
      .trim()

    if (text) cues.push({ speaker, text })
  }

  const turns: Array<{ speaker: string | null; text: string }> = []
  for (const cue of cues) {
    const previous = turns[turns.length - 1]
    if (previous && previous.speaker === cue.speaker) {
      previous.text = `${previous.text} ${cue.text}`
    } else {
      turns.push({ ...cue })
    }
  }

  return turns.map(({ speaker, text }) => (speaker ? `${speaker}: ${text}` : text)).join('\n\n')
}
