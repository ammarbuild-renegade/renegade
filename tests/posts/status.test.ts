import { describe, expect, it } from 'vitest'
import { canTransitionPostStatus } from '@/lib/posts/status'

describe('operator post status transitions', () => {
  it.each([
    ['draft', 'qa'],
    ['qa', 'review'],
    ['qa', 'draft'],
    ['review', 'draft'],
  ] as const)('allows %s → %s', (current, next) => {
    expect(canTransitionPostStatus(current, next)).toBe(true)
  })

  it.each([
    ['draft', 'review'],
    ['draft', 'draft'],
    ['review', 'qa'],
    ['approved', 'draft'],
    ['scheduled', 'draft'],
    ['published', 'draft'],
  ] as const)('rejects %s → %s', (current, next) => {
    expect(canTransitionPostStatus(current, next)).toBe(false)
  })
})
