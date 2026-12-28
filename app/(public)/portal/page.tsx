import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { StatCard } from '@/components/portal/stat-card'
import { ClientPortalShell } from '@/components/portal/client-portal-shell'

export default async function ClientPortalPage() {
  const supabase = await createClient()

  const { data: claimsData } = await supabase.auth.getClaims()
  const userId = claimsData?.claims?.sub

  if (!userId) {
    redirect('/client-login')
  }

  // Confirm that this signed-in user is linked to a client account.
  const { data: membership, error: membershipError } = await supabase
    .from('client_users')
    .select('client_id, email')
    .eq('id', userId)
    .maybeSingle()

  if (membershipError) {
    return (
      <main className="mx-auto max-w-4xl px-6 py-12">
        <h1 className="text-2xl font-semibold">Client portal</h1>
        <p className="text-destructive mt-4 text-sm">
          Unable to load your client account. Please try again.
        </p>
      </main>
    )
  }

  if (!membership) {
    return (
      <main className="mx-auto max-w-4xl px-6 py-12">
        <h1 className="text-2xl font-semibold">Client portal</h1>
        <p className="text-muted-foreground mt-4 text-sm">
          Your login is not linked to a client account yet. Please contact your Renegade team.
        </p>
      </main>
    )
  }

  // RLS ensures the client can only read posts they are allowed to see.
  const { data: posts, error: postsError } = await supabase
    .from('posts')
    .select('id, hook, content, status, created_at')
    .eq('client_id', membership.client_id)
    .order('created_at', { ascending: false })

  if (postsError) {
    return (
      <main className="mx-auto max-w-4xl px-6 py-12">
        <h1 className="text-2xl font-semibold">Your posts</h1>
        <p className="text-destructive mt-4 text-sm">
          Unable to load your posts. Please try again.
        </p>
      </main>
    )
  }

  const allPosts = posts ?? []

  const stats = {
    review: allPosts.filter((post) => post.status === 'review').length,
    approved: allPosts.filter((post) => post.status === 'approved').length,
    scheduled: allPosts.filter((post) => post.status === 'scheduled').length,
    published: allPosts.filter((post) => post.status === 'published').length,
  }

  return (
    <ClientPortalShell>
      <main className="bg-background min-h-screen">
        <div className="mx-auto max-w-7xl px-6 py-10">
          {/* Welcome section */}
          <div className="mb-10">
            <p className="text-muted-foreground mb-2 text-sm font-medium">RENEGADE CLIENT PORTAL</p>

            <h1 className="text-3xl font-semibold tracking-tight">Your content dashboard</h1>

            <p className="text-muted-foreground mt-2 text-sm">
              Review your content, track approvals, and stay updated.
            </p>
          </div>

          {/* Statistics */}
          <section className="mb-10">
            <h2 className="mb-4 text-lg font-semibold">Content overview</h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                title="Awaiting review"
                count={stats.review}
                description="Posts waiting for your feedback"
              />

              <StatCard
                title="Approved"
                count={stats.approved}
                description="Posts approved by you"
              />

              <StatCard
                title="Scheduled"
                count={stats.scheduled}
                description="Posts ready for publishing"
              />

              <StatCard
                title="Published"
                count={stats.published}
                description="Successfully published posts"
              />
            </div>
          </section>

          {/* Posts section */}
          <section>
            <div className="mb-5">
              <h2 className="text-xl font-semibold">Your posts</h2>

              <p className="text-muted-foreground mt-1 text-sm">
                All content shared with you by the Renegade team.
              </p>
            </div>

            {allPosts.length === 0 ? (
              <div className="rounded-xl border border-dashed p-10 text-center">
                <h3 className="font-medium">No posts available yet</h3>

                <p className="text-muted-foreground mt-2 text-sm">
                  Your content will appear here when it is ready.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                {allPosts.map((post) => (
                  <article
                    key={post.id}
                    className="bg-card rounded-xl border p-5 transition-shadow hover:shadow-md"
                  >
                    <div className="mb-4 flex items-center justify-between gap-3">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-medium capitalize ${
                          post.status === 'review'
                            ? 'bg-amber-500/10 text-amber-600'
                            : post.status === 'approved'
                              ? 'bg-green-500/10 text-green-600'
                              : post.status === 'scheduled'
                                ? 'bg-blue-500/10 text-blue-600'
                                : 'bg-muted text-muted-foreground'
                        }`}
                      >
                        {post.status}
                      </span>

                      <span className="text-muted-foreground text-xs">
                        {new Date(post.created_at).toLocaleDateString()}
                      </span>
                    </div>

                    <h3 className="mb-3 leading-relaxed font-semibold">
                      {post.hook || 'Untitled post'}
                    </h3>

                    <p className="text-muted-foreground line-clamp-4 text-sm leading-7">
                      {post.content}
                    </p>

                    <Link
                      href={`/portal/${post.id}`}
                      className="mt-4 inline-block text-sm underline underline-offset-4"
                    >
                      {post.status === 'review' ? 'Read and respond' : 'Open'}
                    </Link>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* Footer */}
          <footer className="mt-12 border-t pt-6 text-center">
            <p className="text-muted-foreground text-xs">Powered by RENEGADE · Client Portal</p>
          </footer>
        </div>
      </main>
    </ClientPortalShell>
  )
}
