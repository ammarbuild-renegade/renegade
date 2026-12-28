import { GOLD_SET_MINIMUM } from '@/lib/scoring/voice'

/**
 * When there is enough material to write an accurate Voice Card.
 *
 * Deliberately its own module, importing nothing that touches the database.
 * The screen that tells the operator what is missing is a client component,
 * and the rest of the Voice Card code reaches `next/headers` through the
 * Supabase server client - importing one from the other pulls a server-only
 * module into the browser bundle and the build stops.
 */

/** What is still needed before a Voice Card is worth generating. */
export type MissingMaterial = 'questionnaire' | 'interview'

export type Readiness = { ready: boolean; missing: MissingMaterial[] }

/**
 * Two rules, both from CLAUDE.md.
 *
 * The questionnaire is always required. It carries the guardrails - the words
 * they hate, the topics that are off limits - and those become hard rules in
 * the card rather than colour. A card generated without them bans nothing.
 *
 * Five of the client's own posts make a usable gold set. Below that the client
 * is cold start, and CLAUDE.md is explicit that their card is generated *after*
 * the first interview rather than before: with no gold set the card leans on
 * self-description, which is exactly what the form stopped collecting, and the
 * interview is where the real voice turns up instead.
 *
 * So a client with five posts is ready as soon as the questionnaire lands, and
 * a client with fewer waits for an interview. Generating earlier is not a
 * faster Voice Card, it is a worse one that someone has to notice and redo.
 */
export function voiceCardReadiness({
  hasQuestionnaire,
  pastPostCount,
  hasProcessedTranscript,
}: {
  hasQuestionnaire: boolean
  pastPostCount: number
  hasProcessedTranscript: boolean
}): Readiness {
  const missing: MissingMaterial[] = []

  if (!hasQuestionnaire) missing.push('questionnaire')
  if (pastPostCount < GOLD_SET_MINIMUM && !hasProcessedTranscript) missing.push('interview')

  return { ready: missing.length === 0, missing }
}

/** What the screen says is still needed, in the operator's words. */
export function describeMissing(missing: MissingMaterial[]): string[] {
  return missing.map((m) =>
    m === 'questionnaire'
      ? 'The onboarding questionnaire. It carries the words and topics this client has ruled out, and those are hard rules in the card.'
      : `An interview. This client has fewer than ${GOLD_SET_MINIMUM} of their own posts, so there is no gold set to learn the voice from — the first conversation is where it turns up.`
  )
}
