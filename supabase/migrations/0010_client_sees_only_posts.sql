-- A client sees their posts. Not the working materials behind them.
--
-- CLAUDE.md rule 9: "Clients get a read-only account. A client sees only their
-- own workspace, and only posts that have reached review or later." Section 6
-- of the Phase 5 guide says the same thing in more detail - no transcripts, no
-- vault, no Voice Card, no Blueprint - and gives the reason: those are the
-- operator's working materials, and a client who reads their own Voice Card
-- answers the next interview differently, which degrades the only input the
-- product runs on.
--
-- Migration 0005 granted a client user select on five of them. That was
-- written in Phase 3, before the client-login scope was settled, and nothing
-- since has needed those grants: the operator's screens read through an
-- operator session, and the portal added in this phase reads only `posts` and
-- `client_users`.
--
-- The screens never showed this material, so nothing visibly leaked. But the
-- publishable key ships to the browser by design, so a signed-in client could
-- read every one of these tables straight from the API. Verified before this
-- migration, with a real client session against the dev database:
--
--   pov_items          2 rows visible
--   pillars            2 rows visible
--   voice_cards        1 row  visible   <- their own Voice Card
--   blueprints         1 row  visible
--   source_documents   2 rows visible
--
-- An RLS policy is the whole access control story for a table. A screen that
-- declines to render something is not a second layer; it is a decoration on
-- top of a grant that is still there.

drop policy if exists "client user reads own pov items"  on pov_items;
drop policy if exists "client user reads own pillars"    on pillars;
drop policy if exists "client user reads own voice card" on voice_cards;
drop policy if exists "client user reads own blueprint"  on blueprints;
drop policy if exists "client user reads own documents"  on source_documents;

-- Deliberately kept, because a client needs each one:
--
--   client_users  "reads own row"                      - resolves their client
--   clients       "reads own client"                   - their name on screen
--   posts         "reads own posts from review onward" - rule 9 itself
--   feedback      read and insert, from review onward  - Phase 5 section 1
--   voice_scores  "from review onward"                 - a score follows its post
--
-- transcripts never had one.
