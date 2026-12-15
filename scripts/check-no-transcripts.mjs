#!/usr/bin/env node
/**
 * Pre-commit guard: keep real interview transcripts out of a public repo.
 *
 * This repo is public and a commit is permanent - force-pushing does not remove
 * a commit from GitHub, it only stops referencing it. So the moment a real
 * client interview is committed, a named person's verbatim conversation has
 * been published and cannot be unpublished. That is the failure this prevents.
 *
 * It blocks on VOLUME, not on the presence of a pattern, because the Phase 4
 * build guide legitimately contains two example cue lines and the parser in
 * lib/transcripts/ contains the regexes that match them. A real transcript has
 * hundreds. The gap between 2 and 222 is wide enough to be unambiguous.
 *
 * Opt-in for a reviewed fixture: put ANONYMISED-FIXTURE in the first three
 * lines of the file. That makes the assertion explicit, puts it on the commit
 * diff where a reviewer sees it, and leaves it greppable afterwards.
 */
import { execSync } from 'node:child_process'
import { readFileSync, statSync } from 'node:fs'

const CUE = /\d{2}:\d{2}:\d{2}[.,]\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}/g
/**
 * A speaker label: a capitalised name, up to four words, then a colon and
 * something after it. "Morgan Reyes: I think" and "MORGAN REYES: I think"
 * both match.
 *
 * It used to be /^\s*[^\s:][^:\n]{0,60}:\s+\S/gm, which matched any
 * "key: value" line and therefore counted every object property in a
 * TypeScript file as a turn. lib/scoring/voice.ts tripped it at 120 "speaker
 * lines" across 2409 words and could not be committed. Requiring the label to
 * start with a capital is what separates a name from an identifier: code
 * writes `name:` and `score:`, transcripts write `Morgan Reyes:`.
 */
const SPEAKER = /^[ \t]*\p{Lu}[\p{L}'\u2019.-]*(?:[ \t]+\p{Lu}[\p{L}'\u2019.-]*){0,3}:[ \t]+\S/gmu

const MAX_CUES = 15
const MAX_SPEAKER_TURNS = 40
const MIN_WORDS_FOR_SPEAKER_CHECK = 2000

const staged = execSync('git diff --cached --name-only --diff-filter=ACM', { encoding: 'utf8' })
  .split('\n')
  .map((s) => s.trim())
  .filter(Boolean)

const problems = []

for (const file of staged) {
  let text
  try {
    if (statSync(file).size > 8_000_000) continue
    text = readFileSync(file, 'utf8')
  } catch {
    continue // deleted, binary, or unreadable - nothing to judge
  }

  // Explicit, reviewable opt-in.
  if (text.split('\n', 3).join('\n').includes('ANONYMISED-FIXTURE')) continue

  if (text.trimStart().startsWith('WEBVTT')) {
    problems.push([file, 'starts with WEBVTT - this is a transcript file'])
    continue
  }

  const cues = (text.match(CUE) ?? []).length
  if (cues > MAX_CUES) {
    problems.push([file, `${cues} subtitle cue lines (limit ${MAX_CUES})`])
    continue
  }

  const words = text.split(/\s+/).filter(Boolean).length
  const turns = (text.match(SPEAKER) ?? []).length
  if (turns > MAX_SPEAKER_TURNS && words > MIN_WORDS_FOR_SPEAKER_CHECK) {
    problems.push([file, `${turns} speaker-labelled lines across ${words} words`])
  }
}

if (problems.length === 0) process.exit(0)

console.error('\n  Commit blocked: transcript content in a PUBLIC repository.\n')
for (const [file, why] of problems) console.error(`    ${file}\n      ${why}`)
console.error(`
  A real interview is a named person's verbatim conversation. This repo is
  public, and a commit cannot be undone - force-pushing leaves the old commit
  reachable on GitHub forever.

  What to do instead:

    - Keep the transcript local. *.vtt and transcripts/ are already gitignored,
      so move it there rather than into the repo tree.
    - To commit a fixture, anonymise it first - names, company names, client
      names, and any figure that identifies someone - then put
      ANONYMISED-FIXTURE in its first three lines.
    - Anonymisation keeps everything the filters are tested on: the quote
      still has to be findable verbatim, the disfluencies survive, and the
      model's habit of tidying a quote is unchanged.

  If you are certain this file is safe and the marker does not fit, commit with
  --no-verify and say why in the commit message.
`)
process.exit(1)
