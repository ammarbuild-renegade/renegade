import { describe, it, expect } from 'vitest'
import { readableProviderError, summariseFailures } from '@/lib/posts/provider-error'

/**
 * The real body that ended a batch run, trimmed of nothing. A test that uses a
 * tidy invented error proves the tidy case and misses the one that happened.
 */
const CREDIT_ERROR =
  '400 {"type":"error","error":{"type":"invalid_request_error","message":"Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits."},"request_id":"req_011CiC4KdjVmZTTajivzPmVu"}'

describe('readableProviderError', () => {
  it('pulls the sentence out of a provider error body', () => {
    expect(readableProviderError(CREDIT_ERROR)).toBe(
      'Your credit balance is too low to access the Anthropic API.'
    )
  })

  it('leaves a plain message alone', () => {
    expect(readableProviderError('No API key configured for this provider.')).toBe(
      'No API key configured for this provider.'
    )
  })

  it('falls back to the raw text when the body is not JSON', () => {
    expect(readableProviderError('503 upstream connect error')).toBe('503 upstream connect error')
  })

  it('does not run on forever', () => {
    expect(readableProviderError('x'.repeat(500)).length).toBeLessThanOrEqual(160)
  })
})

describe('summariseFailures', () => {
  it('says the same failure once, with a count', () => {
    const result = summariseFailures([
      `claude: ${CREDIT_ERROR}`,
      `claude: ${CREDIT_ERROR}`,
      `claude: ${CREDIT_ERROR}`,
      `claude: ${CREDIT_ERROR}`,
    ])
    expect(result).toEqual([
      'claude: Your credit balance is too low to access the Anthropic API. (4 posts)',
    ])
  })

  it('keeps different failures apart, and counts one as one', () => {
    const result = summariseFailures([
      'claude: 400 {"error":{"message":"Out of credit."}}',
      'openai: 503 upstream connect error',
    ])
    expect(result).toEqual(['claude: Out of credit.', 'openai: 503 upstream connect error'])
  })

  it('returns nothing when nothing failed', () => {
    expect(summariseFailures([])).toEqual([])
  })
})
