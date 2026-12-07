/**
 * One date format, everywhere, identical on the server and in the browser.
 *
 * `toLocaleDateString()` with no arguments asks the environment, and the two
 * environments disagree: Node formats with whatever locale the server process
 * has - en-US on Vercel - while the browser uses the operator's. React then
 * finds different text in a client component than the server sent and throws a
 * hydration error, which is how this was found. The Voice Card said
 * "Generated 12/7/2026" and the client page "Completed on 06/12/2026", for
 * dates one day apart.
 *
 * Pinned to en-GB with the month as a word. The locale makes it deterministic;
 * the word removes the real ambiguity, which is not cosmetic here - an
 * operator and a client reading 06/12 in different conventions are six months
 * apart on when an onboarding link expires.
 *
 * UTC for the same reason. Timestamps are stored as timestamptz and a browser
 * in Karachi would otherwise show a different day from the server for anything
 * saved late in the evening.
 */
const DATE = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

/** e.g. "07 Dec 2026". */
export function formatDate(value: string | Date | null | undefined) {
  if (!value) return ''
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return DATE.format(date)
}
