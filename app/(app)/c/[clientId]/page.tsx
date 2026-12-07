import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { CopyLink } from '@/components/copy-link'

/**
 * The client overview.
 *
 * Its job right now is to make the onboarding link permanently retrievable.
 * The link is a capability URL that is emailed once, and Resend's test sender
 * only reaches the operator's own address until a domain is verified - so
 * without somewhere to read it back, a link that failed to arrive would be
 * lost and the client could never be onboarded.
 */
export default async function ClientOverviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ clientId: string }>
  searchParams: Promise<{ emailed?: string }>
}) {
  const { clientId } = await params
  const { emailed } = await searchParams
  const emailFailed = emailed === '0'
  const supabase = await createClient()

  const [{ data: client }, { data: token }, { data: documents }] = await Promise.all([
    supabase.from('clients').select('interview_booked_at').eq('id', clientId).single(),
    supabase
      .from('onboarding_tokens')
      .select('token, expires_at, used_at')
      .eq('client_id', clientId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.from('source_documents').select('type').eq('client_id', clientId),
  ])

  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'
  const expired = token ? new Date(token.expires_at) < new Date() : false
  const counts = (documents ?? []).reduce<Record<string, number>>((acc, d) => {
    acc[d.type] = (acc[d.type] ?? 0) + 1
    return acc
  }, {})

  return (
    <div className="max-w-2xl">
      {/* Shown once, straight after accepting, when the acceptance email was
          rejected. Resend's test sender only delivers to the account holder's
          own address until a domain is verified, so this is the normal case in
          development - and without saying so, the operator assumes the client
          received a link that nobody sent. */}
      {emailFailed && (
        <div className="border-destructive/30 bg-destructive/5 mb-4 rounded-lg border p-4">
          <p className="text-destructive text-sm font-medium">
            The acceptance email could not be sent.
          </p>
          <p className="text-muted-foreground mt-1 text-sm">
            Nothing has reached the client. Copy the onboarding link below and send it to them
            yourself.
          </p>
        </div>
      )}

      <section className="border-border rounded-lg border p-5">
        <h2 className="font-display mb-1 text-lg font-semibold">Onboarding</h2>

        {!token ? (
          <p className="text-muted-foreground text-sm">
            No onboarding link has been issued for this client yet.
          </p>
        ) : token.used_at ? (
          <>
            <p className="text-muted-foreground mb-3 text-sm">
              Completed on {new Date(token.used_at).toLocaleDateString()}. The questionnaire cannot
              be reopened, but this link still takes them to an upload page if they have more posts
              or files to add — good until {new Date(token.expires_at).toLocaleDateString()}.
            </p>
            <CopyLink value={`${origin}/onboarding/${token.token}/add`} />
          </>
        ) : expired ? (
          <p className="text-destructive text-sm">
            This link expired on {new Date(token.expires_at).toLocaleDateString()}. Issue a new one
            before asking the client to continue.
          </p>
        ) : (
          <>
            <p className="text-muted-foreground mb-3 text-sm">
              Not started yet. Send this to the client — it works once and expires on{' '}
              {new Date(token.expires_at).toLocaleDateString()}.
            </p>
            <CopyLink value={`${origin}/onboarding/${token.token}`} />
          </>
        )}
      </section>

      <section className="border-border mt-4 rounded-lg border p-5">
        <h2 className="font-display mb-1 text-lg font-semibold">First interview</h2>
        <p className="text-muted-foreground text-sm">
          {client?.interview_booked_at
            ? `Booked on ${new Date(client.interview_booked_at).toLocaleDateString()}.`
            : 'Not booked yet. The client books it from the end of the onboarding form.'}
        </p>
      </section>

      <section className="border-border mt-4 rounded-lg border p-5">
        <h2 className="font-display mb-2 text-lg font-semibold">Material collected</h2>
        <dl className="grid grid-cols-2 gap-x-8 gap-y-2 text-sm sm:grid-cols-4">
          {[
            ['Questionnaire', counts.questionnaire ?? 0],
            ['Past posts', counts.past_post ?? 0],
            ['Reference posts', counts.reference_post ?? 0],
            ['Brand kit', counts.brand_kit ?? 0],
          ].map(([label, n]) => (
            <div key={label}>
              <dt className="text-muted-foreground font-mono text-[10px] tracking-[0.15em] uppercase">
                {label}
              </dt>
              <dd className="mt-0.5 text-base">{n}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 flex gap-4 text-sm">
          <Link href={`/c/${clientId}/posts`} className="text-brand hover:underline">
            Review past posts
          </Link>
          <Link href={`/c/${clientId}/voice-card`} className="text-brand hover:underline">
            Voice Card
          </Link>
          <Link href={`/c/${clientId}/blueprint`} className="text-brand hover:underline">
            Blueprint
          </Link>
          <Link href={`/c/${clientId}/vault`} className="text-brand hover:underline">
            Knowledge Vault
          </Link>
          <Link href={`/c/${clientId}/pillars`} className="text-brand hover:underline">
            Pillars
          </Link>
          <Link href={`/c/${clientId}/interview-brief`} className="text-brand hover:underline">
            Interview brief
          </Link>
        </p>

        {(counts.past_post ?? 0) < 5 && (
          <p className="text-muted-foreground mt-3 text-xs">
            Fewer than five past posts means no usable gold set — the Voice Card will be doing voice
            direction rather than voice matching.
          </p>
        )}
      </section>
    </div>
  )
}
