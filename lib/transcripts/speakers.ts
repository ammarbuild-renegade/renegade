/**
 * Speaker labels, and deciding which of them is the client.
 *
 * Split out of process.ts so this can be imported anywhere - process.ts pulls
 * in the extraction and filter modules, and through them the AI provider,
 * which has no business being reachable from a screen.
 *
 * One matcher, used by all three places that have to answer the same
 * question. Before this they each answered it differently: the upload route
 * compared case-insensitively, the retry action used an exact `includes`, and
 * the picker defaulted to whoever spoke first. Three answers to one question
 * is how a transcript gets filtered against the wrong person's turns.
 */

/**
 * The distinct speaker labels in a parsed transcript, in the order they first
 * speak.
 *
 * The filters in 4.3 scope the verbatim check to turns belonging to one
 * speaker, so the label they are given has to be a label that is actually in
 * the file. Deriving the list means a mismatch can be reported with the real
 * options in it, rather than discovered as an empty vault.
 */
export function speakerLabelsIn(content: string): string[] {
  const labels = new Set<string>()

  for (const turn of content.split(/\n{2,}/)) {
    const match = turn.match(/^([^:\r\n]{1,80}):\s/)
    if (match) labels.add(match[1].trim())
  }

  return [...labels]
}

/** Collapses runs of whitespace and case, so "Morgan  Reyes" and
 *  "morgan reyes" are the same label. Nothing else is normalised: a pronoun
 *  or a company in the display name is a real difference and must not be
 *  matched away. */
const normalise = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase()

/**
 * The label in `labels` that means the same person as `wanted`, or null.
 *
 * Returns the label **as it appears in the transcript**, not as it was asked
 * for. That matters: the verbatim filter compares the label against the
 * transcript's own turns, so handing it the caller's spelling of a name would
 * scope the check to nobody and drop every item.
 */
export function matchSpeaker(labels: string[], wanted: string | null | undefined): string | null {
  if (!wanted?.trim()) return null

  const target = normalise(wanted)
  return labels.find((label) => normalise(label) === target) ?? null
}

/**
 * Which speaker the picker should start on, or null to start on nothing.
 *
 * Null when the client's name matches no label, and that is the point. The
 * previous default was `labels[0]` - whoever speaks first - and in an
 * interview that is the operator, who opens it. The filter would then scope
 * the verbatim check to the interviewer's turns, drop every item attributed
 * to the client, and fail the run. It failed loudly rather than silently,
 * which is something, but it failed on the first attempt for any client whose
 * stored name is not byte-identical to their display name in the meeting -
 * which is most of them, and is the whole reason the picker exists.
 *
 * An unselected picker makes the operator look at the names. A wrong
 * pre-selection invites them not to.
 */
export function defaultSpeakerFor(labels: string[], clientName: string | null | undefined) {
  return matchSpeaker(labels, clientName)
}
