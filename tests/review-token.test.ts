import { describe, it, expect } from 'vitest'
import { newToken, CLIENT_VISIBLE, TOKEN_DAYS } from '@/lib/posts/review'

/**
 * The token itself. The database-backed halves of this module are covered by
 * §1-T, the isolation suite, which runs against real rows with real policies;
 * what is testable here without a database is the thing the whole capability
 * rests on, which is that the token is not guessable.
 */
describe('newToken', () => {
  it('carries 32 bytes of entropy', () => {
    // base64url of 32 bytes is 43 characters, unpadded.
    expect(newToken()).toHaveLength(43)
  })

  it('is URL-safe — it travels in a path segment', () => {
    for (let i = 0; i < 200; i++) {
      expect(newToken()).toMatch(/^[A-Za-z0-9_-]+$/)
    }
  })

  it('does not repeat', () => {
    const seen = new Set(Array.from({ length: 2000 }, newToken))
    expect(seen.size).toBe(2000)
  })

  it('is long enough to survive the length guard in postByToken', () => {
    expect(newToken().length).toBeGreaterThanOrEqual(32)
  })

  it('looks nothing like a uuid, which is the point', () => {
    expect(newToken()).not.toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-/)
  })
})

describe('what a token may show', () => {
  it('never exposes a draft or a post in QA', () => {
    expect(CLIENT_VISIBLE).not.toContain('draft')
    expect(CLIENT_VISIBLE).not.toContain('qa')
  })

  it('matches the statuses the posts RLS policy grants a client user', () => {
    // migration 0006: "client user reads own posts from review onward".
    // The token path and the logged-in path must agree, or one of them is a
    // disclosure the other refuses.
    expect([...CLIENT_VISIBLE]).toEqual(['review', 'approved', 'scheduled', 'published'])
  })
})

describe('expiry', () => {
  it('is a month, not forever', () => {
    expect(TOKEN_DAYS).toBe(30)
    expect(TOKEN_DAYS).toBeGreaterThan(0)
  })
})
