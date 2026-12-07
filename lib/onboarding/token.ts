import { createAdminClient } from '@/lib/supabase/admin'

export type TokenCheck =
  { ok: true; clientId: string } | { ok: false; reason: 'unknown' | 'expired' | 'used' }

/**
 * `allowUsed` is for uploads only.
 *
 * Submitting the questionnaire stays single-use: the link is spent the moment
 * the form is sent, so the answers cannot be replaced by anyone who later gets
 * hold of the URL. Adding a document is different. Clients send posts after
 * the call, they forget a file, they find a better one - and making them redo
 * the whole intake to attach it is why an operator ends up emailing files to
 * themselves instead. Expiry still applies in both cases.
 */
export async function checkToken(
  token: string,
  { allowUsed = false }: { allowUsed?: boolean } = {}
): Promise<TokenCheck> {
  const supabase = createAdminClient()

  const { data } = await supabase
    .from('onboarding_tokens')
    .select('client_id, expires_at, used_at')
    .eq('token', token)
    .single()

  if (!data) return { ok: false, reason: 'unknown' }
  if (data.used_at && !allowUsed) return { ok: false, reason: 'used' }
  if (new Date(data.expires_at) < new Date()) return { ok: false, reason: 'expired' }

  return { ok: true, clientId: data.client_id }
}
