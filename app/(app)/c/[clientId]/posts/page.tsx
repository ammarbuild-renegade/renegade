import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { splitCandidates } from '@/lib/posts/split'
import { SplitControl } from './split-control'
import { RemoveDocument } from './remove-document'
import { DocumentUpload } from '@/components/document-upload'
import { acceptFor } from '@/lib/intake/store-document'

/**
 * The client's past posts, and the place to separate a bulk upload.
 *
 * Clients export their posts into one file rather than pasting them one at a
 * time. Stored whole, that document is useless to the Voice Card: the gold set
 * is five to eight individual posts the operator picks between, and a blob can
 * only be chosen entire or not at all.
 */
export default async function PastPostsPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params
  const supabase = await createClient()

  const { data: posts } = await supabase
    .from('source_documents')
    .select('id, content, storage_path, created_at')
    .eq('client_id', clientId)
    .eq('type', 'past_post')
    .order('created_at')

  // Offer a split only at three or more. A single post that happens to contain
  // a blank line reads as "2 posts" to the loosest strategy, and after a split
  // the page would keep inviting the operator to cut up individual posts.
  // Three is the point where it is a document rather than a false positive.
  //
  // Text uploaded before the route started extracting it lives only in storage,
  // so fall back to the file.
  const admin = createAdminClient()
  const enriched = await Promise.all(
    (posts ?? []).map(async (p) => {
      let text = p.content ?? ''
      if (!text && p.storage_path) {
        const { data: file } = await admin.storage.from('client-files').download(p.storage_path)
        if (file) text = await file.text()
      }
      return { ...p, text, candidates: splitCandidates(text) }
    })
  )

  const SPLIT_THRESHOLD = 3
  const splittable = enriched.filter((p) => (p.candidates[0]?.posts.length ?? 0) >= SPLIT_THRESHOLD)
  const usable = enriched.length - splittable.length

  return (
    <div className="max-w-2xl">
      <h1 className="font-display mb-1 text-2xl font-semibold">Past posts</h1>
      <p className="text-muted-foreground mb-6 text-sm">
        The client&rsquo;s own writing. The Voice Card picks five to eight of these as the gold set,
        so they need to be separate posts rather than one document.
      </p>

      {/*
        The operator's own way in.

        Onboarding is a one-time form, so without this a client who sends posts
        after the call - which is most of them - leaves the operator with a file
        they cannot put anywhere. Both types are here because the distinction
        matters more than it looks: the client's own writing feeds the gold set,
        a creator they admire never may.
      */}
      <section className="border-border mb-6 rounded-lg border p-5">
        <h2 className="font-display mb-1 text-lg font-semibold">Add documents</h2>
        <p className="text-muted-foreground mb-4 text-sm">
          For anything that arrives outside onboarding. .txt, .md, .docx and .pdf, up to 4 MB each.
        </p>

        <DocumentUpload
          endpoint={`/api/clients/${clientId}/documents`}
          refreshAfter
          areas={[
            {
              type: 'past_post',
              label: 'The client’s own posts',
              body: 'Written by them. These are what the Voice Card learns the voice from, and the gold set is chosen from these only.',
              accept: acceptFor('past_post'),
            },
            {
              type: 'reference_post',
              label: 'Posts by creators they admire',
              body: 'Written by someone else. Used for direction, never as a style example — and never in the gold set.',
              accept: acceptFor('reference_post'),
            },
          ]}
        />
      </section>

      {enriched.length === 0 ? (
        <div className="border-border rounded-lg border border-dashed p-10 text-center">
          <h2 className="font-display mb-2 text-lg font-semibold">No past posts yet</h2>
          <p className="text-muted-foreground mx-auto max-w-sm text-sm">
            They arrive when the client completes onboarding, or you can add them above. Without
            them the Voice Card can only do voice direction, not voice matching.
          </p>
        </div>
      ) : (
        <>
          {splittable.length > 0 && (
            <section className="border-border mb-6 rounded-lg border p-5">
              <h2 className="font-display mb-1 text-lg font-semibold">
                {splittable.length === 1 ? 'A document' : `${splittable.length} documents`} to
                separate
              </h2>
              <p className="text-muted-foreground mb-4 text-sm">
                An uploaded file is stored as one document, however many posts are inside it. The
                Voice Card picks five to eight <em>individual</em> posts for the gold set, so it
                needs them as separate rows — a whole file can only be chosen entire or not at all.
                Splitting is one click and does not touch the original file.
              </p>

              {splittable.map((p) => (
                <div
                  key={p.id}
                  className="border-border mt-4 border-t pt-4 first:mt-0 first:border-0 first:pt-0"
                >
                  <div className="mb-3 flex items-baseline justify-between gap-3">
                    <p className="text-muted-foreground font-mono text-[11px]">
                      {p.storage_path?.split('/').pop() ?? 'Pasted text'} · {p.text.length}{' '}
                      characters
                    </p>
                    <RemoveDocument documentId={p.id} what="this file" />
                  </div>
                  <SplitControl documentId={p.id} candidates={p.candidates} />
                </div>
              ))}
            </section>
          )}

          <p className="text-muted-foreground mb-3 text-sm">
            {usable} individual {usable === 1 ? 'post' : 'posts'} ready
            {usable < 5 && usable > 0 && ' — fewer than five means no usable gold set'}
          </p>

          <ul className="flex flex-col">
            {enriched
              .filter((p) => (p.candidates[0]?.posts.length ?? 0) < SPLIT_THRESHOLD)
              .map((p) => (
                <li key={p.id} className="border-border flex items-start gap-3 border-t py-3">
                  <p className="line-clamp-3 flex-1 text-sm whitespace-pre-wrap">
                    {p.text || (
                      <span className="text-muted-foreground italic">No readable text</span>
                    )}
                  </p>
                  <span className="shrink-0 pt-0.5">
                    <RemoveDocument documentId={p.id} what="this post" />
                  </span>
                </li>
              ))}
          </ul>
        </>
      )}
    </div>
  )
}
