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
  label: string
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
const MIN_CHARS = 80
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
    { strategy: 'heading', label: 'Markdown headings (## …)', posts: usable(byHeading(text)) },
    { strategy: 'label', label: 'Numbered labels (Post 1, 2., …)', posts: usable(byLabel(text)) },
    { strategy: 'rule', label: 'Horizontal rules (---)', posts: usable(byRule(text)) },
    { strategy: 'blank-line', label: 'Blank lines', posts: usable(byBlankLine(text)) },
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
