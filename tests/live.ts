/**
 * Whether a real Supabase project is configured for this run.
 *
 * 24 of the tests in this suite talk to a live database: they create operators
 * through the admin API, sign them in, and check that one cannot read the
 * other's rows. There is no way to assert that against a mock, because the
 * thing under test is Postgres policy evaluation, not our code.
 *
 * CI has no database. It sets the Supabase variables to placeholders anyway,
 * because `next build` imports modules that read them at module scope. So
 * "the variable is set" does not mean "there is a project to talk to", and the
 * placeholder host has to be recognised as what it is.
 *
 * The suites that need a database skip themselves when this returns false.
 * The alternative - naming the model-free files in a CI-only script - puts the
 * decision in the workflow, where the next model-free test file silently is
 * not run until somebody remembers to add it. Here the test file declares its
 * own requirement, and CI runs everything that can run.
 *
 * Evaluated lazily, not at import: vitest's setupFiles load .env.local, and
 * they run before test files but after this module could be hoisted.
 */
export function hasLiveSupabase(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const secret = process.env.SUPABASE_SECRET_KEY

  if (!url || !secret) return false
  if (url.includes('placeholder')) return false
  if (secret.includes('placeholder')) return false

  return true
}

/**
 * Printed once when the database-backed suites skip, so a green CI run does
 * not read as "all 36 tests passed". A skip that nobody notices is a test that
 * quietly stopped existing.
 */
export function skipReason(): string {
  return 'no live Supabase project configured (NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SECRET_KEY)'
}
