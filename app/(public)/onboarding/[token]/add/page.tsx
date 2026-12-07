import { createAdminClient } from '@/lib/supabase/admin'
import { checkToken } from '@/lib/onboarding/token'
import { DocumentUpload } from '@/components/document-upload'
import { acceptFor } from '@/lib/intake/store-document'

/**
 * The client adding more files, after onboarding is done.
 *
 * Deliberately not the onboarding form. Nothing here asks a question or
 * touches their answers - a client who remembers a post two weeks later should
 * not have to re-read five screens of questionnaire to attach it, and the
 * operator should not have to collect files by email because the only door
 * closed behind them.
 *
 * The same token as before, which is why it keeps working: a used token is
 * accepted for uploads and refused for the questionnaire. Expiry applies.
 */
export default async function AddDocumentsPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const check = await checkToken(token, { allowUsed: true })

  if (!check.ok) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6">
        <h1 className="font-display mb-2 text-2xl font-semibold">This link is not valid</h1>
        <p className="text-muted-foreground text-sm">
          {check.reason === 'expired'
            ? 'This link has expired. Ask for a new one and it will work again.'
            : 'We could not find this link. Please check it, or ask for a new one.'}
        </p>
      </main>
    )
  }

  // Shown so the client can see they are adding to the right place, and
  // nothing more than the name.
  const { data: client } = await createAdminClient()
    .from('clients')
    .select('name')
    .eq('id', check.clientId)
    .maybeSingle()

  return (
    <main className="mx-auto min-h-screen max-w-xl px-6 py-16">
      <h1 className="font-display mb-1 text-2xl font-semibold">Add to your material</h1>
      <p className="text-muted-foreground mb-8 text-sm">
        {client?.name ? `For ${client.name}. ` : ''}Anything you send here goes straight into your
        file. No forms, and nothing you have already answered gets asked again.
      </p>

      <DocumentUpload
        endpoint={`/api/onboarding/${token}/upload`}
        areas={[
          {
            type: 'past_post',
            label: 'Your own posts',
            body: 'Posts you wrote yourself. These are what teach the system how you write, so the more the better.',
            accept: acceptFor('past_post'),
          },
          {
            type: 'reference_post',
            label: 'Posts by people you admire',
            body: 'Written by someone else. These show us where you want to get to — we never copy their style.',
            accept: acceptFor('reference_post'),
          },
          {
            type: 'brand_kit',
            label: 'Brand files',
            body: 'Logos, colours, fonts, a deck — anything that says how your brand should look.',
            accept: acceptFor('brand_kit'),
          },
        ]}
      />

      <p className="text-muted-foreground mt-8 text-sm">
        You can come back to this link whenever you have something to add.
      </p>
    </main>
  )
}
