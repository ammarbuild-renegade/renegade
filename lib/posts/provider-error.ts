/**
 * A provider failure, in words an operator can act on.
 *
 * What a provider throws is its HTTP body: a status code and a JSON object
 * with the real sentence buried three keys deep. Shown raw it fills the screen
 * - four posts that each lost one draft printed four copies of the same
 * hundred-character credit error, and the page became the error rather than
 * the posts.
 *
 * The raw text still goes to the server log. This is only what the operator
 * reads.
 */
export function readableProviderError(raw: string): string {
  const match = raw.match(/\{[\s\S]*\}/)
  if (match) {
    try {
      const body = JSON.parse(match[0])
      const message = body?.error?.message ?? body?.message
      if (typeof message === 'string' && message.trim()) return tidy(message)
    } catch {
      // Not JSON after all. Fall through to the raw string.
    }
  }
  return tidy(raw)
}

/** One sentence, and no link to a billing page the operator cannot reach from
 *  here anyway. */
function tidy(message: string): string {
  const first = message.split(/(?<=\.)\s/)[0] ?? message
  return first.replace(/\s+/g, ' ').trim().slice(0, 160)
}

/**
 * Collapse repeated failures into one line each.
 *
 * Every post in a batch hits the same empty account at the same moment, so the
 * failures are the same failure. Counting them says what happened once;
 * listing them says it four times and buries the work.
 */
export function summariseFailures(all: string[]): string[] {
  const counts = new Map<string, number>()
  for (const f of all) {
    const [provider, ...rest] = f.split(': ')
    const key = `${provider}: ${readableProviderError(rest.join(': '))}`
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return [...counts].map(([text, n]) => (n === 1 ? text : `${text} (${n} posts)`))
}
