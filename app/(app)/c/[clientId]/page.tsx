import Link from 'next/link'
import { AlertTriangle, ArrowRight, CalendarCheck, Link2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { CopyLink } from '@/components/copy-link'
import { ErrorPanel } from '@/components/error-panel'
import { PageHeader } from '@/components/page-header'
import { SectionCard } from '@/components/section-card'
import { StatusPill } from '@/components/status-pill'
import { formatDate } from '@/lib/format/date'

/**
 * The client overview.
 *
 * Its job right now is to make the onboarding link permanently retrievable.
 * The link is a capability URL that is emailed once, and Resend's test sender
 * only reaches the operator's own address until a domain is verified - so
 * without somewhere to read it back, a link that failed to arrive would be
 * lost and the client could never be onboarded.
 *
 * It no longer carries the row of links to the other screens: the sidebar's
 * client nav does that from every screen, not only this one.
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

  const [{ data: client }, { data: token }, { data: documents }, { data: generatedPosts }] =
    await Promise.all([
      supabase
        .from('clients')
        .select('name, company, status, interview_booked_at')
        .eq('id', clientId)
        .single(),
      supabase
        .from('onboarding_tokens')
        .select('token, expires_at, used_at')
        .eq('client_id', clientId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase.from('source_documents').select('type').eq('client_id', clientId),
      supabase
        .from('posts')
        .select('id, content, status, created_at')
        .eq('client_id', clientId)
        .order('created_at', { ascending: false })
        .limit(10),
    ])

  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'
  const expired = token ? new Date(token.expires_at) < new Date() : false
  const counts = (documents ?? []).reduce<Record<string, number>>((acc, d) => {
    acc[d.type] = (acc[d.type] ?? 0) + 1
    return acc
  }, {})

  return (
    <div className="max-w-2xl">
      <PageHeader
        eyebrow="Overview"
        title={client?.name ?? 'Client'}
        description={client?.company ?? undefined}
        action={client?.status ? <StatusPill status={client.status} /> : undefined}
      />

      {/* Shown once, straight after accepting, when the acceptance email was
          rejected. Resend's test sender only delivers to the account holder's
          own address until a domain is verified, so this is the normal case in
          development - and without saying so, the operator assumes the client
          received a link that nobody sent. */}
      {emailFailed && (
        <div className="mb-4">
          <ErrorPanel title="The acceptance email could not be sent.">
            Nothing has reached the client. Copy the onboarding link below and send it to them
            yourself.
          </ErrorPanel>
        </div>
      )}

      <div className="flex flex-col gap-4">
        <SectionCard title="Onboarding">
          {!token ? (
            <p className="text-muted-foreground text-sm">
              No onboarding link has been issued for this client yet.
            </p>
          ) : token.used_at ? (
            <>
              <p className="text-muted-foreground mb-3 text-sm">
                Completed on {formatDate(token.used_at)}. The questionnaire cannot be reopened, but
                this link still takes them to an upload page if they have more posts or files to add
                — good until {formatDate(token.expires_at)}.
              </p>
              <CopyLink value={`${origin}/onboarding/${token.token}/add`} />
            </>
          ) : expired ? (
            <p className="text-destructive flex items-start gap-2 text-sm">
              <AlertTriangle size={15} strokeWidth={1.75} className="mt-0.5 shrink-0" />
              This link expired on {formatDate(token.expires_at)}. Issue a new one before asking the
              client to continue.
            </p>
          ) : (
            <>
              <p className="text-muted-foreground mb-3 flex items-start gap-2 text-sm">
                <Link2 size={15} strokeWidth={1.75} className="mt-0.5 shrink-0" />
                Not started yet. Send this to the client — it works once and expires on{' '}
                {formatDate(token.expires_at)}.
              </p>
              <CopyLink value={`${origin}/onboarding/${token.token}`} />
            </>
          )}
        </SectionCard>

        <SectionCard title="First interview">
          <p className="text-muted-foreground flex items-start gap-2 text-sm">
            <CalendarCheck size={15} strokeWidth={1.75} className="mt-0.5 shrink-0" />
            {client?.interview_booked_at
              ? `Booked on ${formatDate(client.interview_booked_at)}.`
              : 'Not booked yet. The client books it from the end of the onboarding form.'}
          </p>
        </SectionCard>

        <SectionCard title="Material collected">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ['Questionnaire', counts.questionnaire ?? 0],
              ['Past posts', counts.past_post ?? 0],
              ['Reference posts', counts.reference_post ?? 0],
              ['Brand kit', counts.brand_kit ?? 0],
            ].map(([label, n]) => (
              <div key={label} className="border-border bg-muted/40 rounded-lg border px-3 py-2.5">
                <dd className="font-display text-2xl leading-none font-semibold">{n}</dd>
                <dt className="text-muted-foreground mt-1.5 font-mono text-xs tracking-[0.12em] uppercase">
                  {label}
                </dt>
              </div>
            ))}
          </dl>

          {(counts.past_post ?? 0) < 5 && (
            <p className="border-brand-line bg-brand-soft/60 text-foreground mt-4 rounded-lg border px-3 py-2.5 text-sm">
              Fewer than five past posts means no usable gold set — the Voice Card will be doing
              voice direction rather than voice matching.
            </p>
          )}

          <Link
            href={`/c/${clientId}/material`}
            className="text-brand mt-4 inline-flex items-center gap-1.5 text-sm hover:underline"
          >
            Review the material
            <ArrowRight size={14} strokeWidth={2} />
          </Link>
        </SectionCard>
        <SectionCard
          title="Posts"
          action={
            <Link
              href={`/c/${clientId}/posts/new`}
              className="text-brand text-sm underline-offset-4 hover:underline"
            >
              Write a post
            </Link>
          }
        >
          {(generatedPosts ?? []).length === 0 ? (
            <p className="text-muted-foreground text-sm">
              No posts written yet. Once the vault has items and a pillar is set,{' '}
              <Link
                href={`/c/${clientId}/posts/new`}
                className="text-brand underline-offset-4 hover:underline"
              >
                write the first one
              </Link>
              .
            </p>
          ) : (
            <ul className="divide-border divide-y">
              {(generatedPosts ?? []).map((post) => (
                <li key={post.id} className="py-3">
                  <Link
                    href={`/c/${clientId}/posts/${post.id}`}
                    className="flex items-center gap-3 hover:underline"
                  >
                    <span className="min-w-0 flex-1 truncate text-sm">
                      {post.content.split('\n')[0]}
                    </span>
                    <StatusPill status={post.status} />
                  </Link>
                  <p className="text-muted-foreground mt-1 text-sm">
                    {formatDate(post.created_at)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>
    </div>
  )
}
