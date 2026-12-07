import { createClient } from '@/lib/supabase/server'
import { PageHeader } from '@/components/page-header'
import { SectionCard } from '@/components/section-card'
import { SignOutButton } from '@/components/workspace/sign-out-button'
import { BookingUrlForm } from './booking-url-form'

export default async function SettingsPage() {
  const supabase = await createClient()
  const { data: claims } = await supabase.auth.getClaims()
  const operatorId = claims?.claims?.sub

  const { data: operator } = await supabase
    .from('operators')
    .select('full_name, email, booking_url')
    .eq('id', operatorId ?? '')
    .maybeSingle()

  return (
    <div className="max-w-xl">
      <PageHeader
        eyebrow="Operator"
        title="Settings"
        description={`${operator?.full_name ? `${operator.full_name} · ` : ''}${operator?.email ?? ''}`}
      />

      <SectionCard
        title="First interview booking"
        description="When a client finishes onboarding, the last screen offers them a button to book their first interview. Without a link here, that screen just tells them to wait for you."
      >
        <BookingUrlForm current={operator?.booking_url ?? ''} />
      </SectionCard>

      {/* Also here, not only in the sidebar. The sidebar is hidden below lg,
          so on a phone this is the only way out of a session - which the
          two-operator isolation check in CLAUDE.md needs to be able to
          demonstrate. */}
      <div className="mt-4">
        <SectionCard
          title="Session"
          description="Signing out clears this browser's session. Client workspaces are unaffected."
        >
          <div className="w-fit">
            <SignOutButton />
          </div>
        </SectionCard>
      </div>
    </div>
  )
}
