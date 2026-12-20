/**
 * Proves the token module against real rows: mint, look up, and the three
 * ways a lookup must fail. Restores the post it borrows.
 */
import { config } from 'dotenv'
config({ path: '.env.local' })

import { createAdminClient } from '../lib/supabase/admin'
import { mintReviewToken, postByToken } from '../lib/posts/review'

const ok = (label: string, pass: boolean) => console.log(`  ${pass ? 'PASS' : 'FAIL'}  ${label}`)

async function main() {
  const db = createAdminClient()

  const { data: post } = await db
    .from('posts')
    .select('id, status, review_token, review_requested_at, token_expires_at')
    .eq('status', 'draft')
    .limit(1)
    .maybeSingle()

  if (!post) {
    console.log('  no draft post to borrow — run a generation first')
    return
  }
  console.log(`  borrowing post ${post.id.slice(0, 8)} (status ${post.status})\n`)

  // 1. Mint.
  const minted = await mintReviewToken(post.id, db)
  if ('error' in minted) {
    console.log('  FAIL  minting: ' + minted.error)
    return
  }
  ok('mints a 43-character token', minted.token.length === 43)

  const { data: after } = await db
    .from('posts')
    .select('status, review_requested_at, token_expires_at')
    .eq('id', post.id)
    .single()

  ok('moves the post to review', after!.status === 'review')
  ok('stamps review_requested_at in the same update', Boolean(after!.review_requested_at))
  const days = (new Date(after!.token_expires_at!).getTime() - Date.now()) / 86_400_000
  ok(`expires in ~30 days (${days.toFixed(1)})`, days > 29 && days < 30.1)

  // 2. Look up.
  const found = await postByToken(minted.token, db)
  ok('the token opens its post', found?.id === post.id)
  ok('and carries the client name for the page', Boolean(found?.clientName))

  // 3. The three failures.
  ok('a wrong token opens nothing', (await postByToken('x'.repeat(43), db)) === null)
  ok('a short token is refused before the query', (await postByToken('abc', db)) === null)

  await db.from('posts').update({ status: 'draft' }).eq('id', post.id)
  ok('a post pulled back to draft stops opening', (await postByToken(minted.token, db)) === null)

  await db.from('posts').update({ status: 'review' }).eq('id', post.id)
  await db
    .from('posts')
    .update({ token_expires_at: new Date(Date.now() - 1000).toISOString() })
    .eq('id', post.id)
  ok('an expired token stops opening', (await postByToken(minted.token, db)) === null)

  // 4. Cannot be sent twice.
  await db.from('posts').update({ token_expires_at: after!.token_expires_at }).eq('id', post.id)
  const again = await mintReviewToken(post.id, db)
  ok(
    'a post already with the client cannot be re-sent',
    'error' in again && again.error.includes('already with the client')
  )

  // Restore.
  await db
    .from('posts')
    .update({
      status: post.status,
      review_token: post.review_token,
      review_requested_at: post.review_requested_at,
      token_expires_at: post.token_expires_at,
    })
    .eq('id', post.id)

  const { data: restored } = await db
    .from('posts')
    .select('status, review_token')
    .eq('id', post.id)
    .single()
  ok(
    'post restored to how it was found',
    restored!.status === post.status && !restored!.review_token
  )
}

main()
