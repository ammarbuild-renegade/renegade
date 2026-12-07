/**
 * Splitting a document of many posts into individual posts.
 *
 * Clients do not paste posts one at a time. They export the lot into a single
 * file - "My top 20 LinkedIn posts" - and upload that. Stored as one row, it
 * is useless to the Voice Card: the gold set is five to eight *individual*
 * posts the operator chooses between, so a single blob can only ever be picked
 * whole or not at all.
 *
 * The split is never automatic. The operator picks a strategy, sees what it
 * produced, and confirms - because no heuristic survives every export format,
 * and silently mangling someone's writing is worse than asking.
 */

/**
 * One list, so a strategy cannot exist here and be missing from the server
 * action that validates it.
 *
 * It was: 'label' was added to the type and not to the action's own copy of
 * the list, so choosing it failed with "Invalid request." The parameter is
 * typed SplitStrategy, so TypeScript saw nothing wrong - the action's list was
 * a separate set of string literals. Anything validating a strategy derives it
 * from here now.
 */
export const SPLIT_STRATEGIES = ['heading', 'label', 'rule', 'blank-line'] as const

export type SplitStrategy = (typeof SPLIT_STRATEGIES)[number]

export type SplitCandidate = {
  strategy: SplitStrategy
  /** Names the divider, written to follow "divided by …". */
  description: string
  /**
   * Whether the divider means anything on its own.
   *
   * A heading, a "Post 1" label or a horizontal rule is put there to separate
   * posts. A blank line is not: LinkedIn posts are written in single-line
   * paragraphs, so the gap inside a post looks exactly like the gap between
   * two. Splitting on it shredded a real client's document into paragraphs,
   * and the screen said "3 separate posts" with complete confidence.
   */
  confident: boolean
  posts: string[]
}

/** Markdown headings: "## Post 1", "### 3.", and so on. Not the document title. */
function byHeading(text: string): string[] {
  return text
    .split(/^#{2,6} .*$/m)
    .map((s) => s.trim())
    .filter(Boolean)
}

/**
 * Lines that label a post rather than mark it up: "Post 1", "3.", "#4".
 *
 * Needed because .docx and .pdf lose all structure when their text is
 * extracted. A Word file whose headings read "Post 1" arrives as the plain
 * line "Post 1", so the heading strategy finds nothing and only this works.
 */
function byLabel(text: string): string[] {
  return text
    .split(/^[ \t]*(?:post[ \t]*#?\d+|#?\d{1,2}[.)])[ \t]*$/gim)
    .map((s) => s.trim())
    .filter(Boolean)
}

/** Horizontal rules, the other common export separator. */
function byRule(text: string): string[] {
  return text
    .split(/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/m)
    .map((s) => s.trim())
    .filter(Boolean)
}

/** Two or more blank lines. The loosest option, and the last resort. */
function byBlankLine(text: string): string[] {
  return text
    .split(/\n\s*\n\s*\n+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

/**
 * A LinkedIn post is not one line, and it is not a chapter. Segments outside
 * this range are almost always a heading that was left stranded or a strategy
 * that did not match the document at all.
 */
/**
 * Set against what the operator actually writes: 80 to 350 words per post,
 * which is roughly 480 to 2,400 characters.
 *
 * 400 sits below the shortest real post with room to spare, and well above a
 * paragraph. It was 80, and at 80 a paragraph counted as a post: a real
 * client's document was split on blank lines into rows of 82 to 110
 * characters - "They assume silence = rejection." on its own - each then
 * offered to the Voice Card as writing to learn a voice from.
 *
 * The asymmetry is deliberate. Failing to split a document of unusually short
 * posts is visible and recoverable - the operator sees one row and asks for
 * the posts separately. Splitting a single post into eleven pieces is neither:
 * it looks like success, and the Voice Card is quietly built on paragraphs.
 *
 * MAX_CHARS stays generous at 8000, about three times the longest post in that
 * range, because the cost of being wrong at the top end is only a missed
 * split.
 */
const MIN_CHARS = 400
const MAX_CHARS = 8000

function usable(posts: string[]): string[] {
  return posts.filter((p) => p.length >= MIN_CHARS && p.length <= MAX_CHARS)
}

/**
 * Tries every strategy and reports what each would produce, best first.
 *
 * Returning all of them rather than guessing is deliberate: the operator can
 * see that headings gave 20 posts and blank lines gave 94, and pick. A single
 * auto-detected answer gives them nothing to disagree with.
 */
export function splitCandidates(text: string): SplitCandidate[] {
  const candidates: SplitCandidate[] = [
    {
      strategy: 'heading',
      description: 'a heading above each one',
      confident: true,
      posts: usable(byHeading(text)),
    },
    {
      strategy: 'label',
      description: 'a line like “Post 1” above each one',
      confident: true,
      posts: usable(byLabel(text)),
    },
    {
      strategy: 'rule',
      description: 'a dividing line between them',
      confident: true,
      posts: usable(byRule(text)),
    },
    {
      strategy: 'blank-line',
      description: 'blank lines, which a post also contains',
      confident: false,
      posts: usable(byBlankLine(text)),
    },
  ]

  // Most posts first, but a strategy that found only one has not split
  // anything and is not worth offering above one that did.
  return candidates
    .filter((c) => c.posts.length > 0)
    .sort((a, b) => b.posts.length - a.posts.length)
}

/** Applies one strategy. Returns an empty array when it does not fit. */
export function splitPosts(text: string, strategy: SplitStrategy): string[] {
  const fn =
    strategy === 'heading'
      ? byHeading
      : strategy === 'label'
        ? byLabel
        : strategy === 'rule'
          ? byRule
          : byBlankLine
  return usable(fn(text))
}
