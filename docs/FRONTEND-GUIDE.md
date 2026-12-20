# Front end — what already exists, and how to build with it

Read this before writing a screen. It is short on purpose.

Everything here is on `main` today. The point of the document is that most of what a new
screen needs has already been written, and writing it a second time is how two screens stop
agreeing with each other.

> **If you are typing `#` followed by six hex digits into a `.tsx` file, stop.** There are
> **zero** hex literals in `app/` and `components/` on `main`, and that is not an accident —
> it is what makes dark mode resolve and what keeps one brand colour from becoming six
> slightly different maroons.

---

## 1. Colour: use the token name, never the value

The tokens are defined once in `app/globals.css`. In a component you refer to them by name
through Tailwind, and the value is resolved for you in both light and dark mode.

| Use this              | For                                             |
| --------------------- | ----------------------------------------------- |
| `brand`               | The one accent. One or two per screen, not more |
| `brand-soft`          | Tinted background behind a brand element        |
| `brand-line`          | Hairline border on a brand element              |
| `background`          | The page                                        |
| `foreground`          | Body text                                       |
| `muted-foreground`    | Secondary text, captions, descriptions          |
| `card`                | A raised surface                                |
| `border`              | Every ordinary divider and outline              |
| `destructive`         | Errors and destructive actions                  |
| `muted`               | A recessed surface                              |
| `accent`              | Hover and selected states                       |
| `primary`/`secondary` | Button fills — usually via `Button`, not direct |

Each also has a `-foreground` partner where text sits on it (`card-foreground`,
`primary-foreground`, and so on).

```tsx
// No. This is the bug from #40 and #42.
<div className="rounded-xl bg-[#FBEFF1] text-[#A82B45] border border-[#EAE5E3]">
  <p className="text-[#89817E]">Waiting for feedback</p>
</div>

// Yes. Same look, resolves in dark mode, one place to change it.
<div className="rounded-xl bg-brand-soft text-brand border border-brand-line">
  <p className="text-muted-foreground">Waiting for feedback</p>
</div>
```

`docs/DESIGN-BRIEF.md` lists the hex values those tokens resolve to. **That is a reference for
designing in Figma, not for building.** In code the name is the contract; the value is an
implementation detail that changes between light and dark.

---

## 2. The five shared pieces

All at `components/`, all imported with the `@/` alias.

```tsx
import { PageHeader } from '@/components/page-header'
import { EmptyState } from '@/components/empty-state'
import { ErrorPanel } from '@/components/error-panel'
import { SectionCard } from '@/components/section-card'
import { StatusPill } from '@/components/status-pill'
```

| Component     | Props                                                           |
| ------------- | --------------------------------------------------------------- |
| `PageHeader`  | `eyebrow?`, `title`, `description?`, `action?`                  |
| `EmptyState`  | `icon` (a Lucide icon), `title`, `children`, `note?`, `action?` |
| `ErrorPanel`  | `title`, `children?`, `action?`                                 |
| `SectionCard` | `title`, `description?`, `action?`, `children`                  |
| `StatusPill`  | `status`, `tone?`, `className?`                                 |

`StatusPill` already knows the tone for every status the app stores — `active`, `onboarding`,
`paused`, `archived`, `new`, `accepted`, `rejected`, `draft`, `qa`, `review` and the rest of
the post flow. Pass the status string and leave `tone` alone unless you have a reason.

**These are not decoration.** CLAUDE.md requires an empty state with a next action and an error
state that says what to do **on every screen**. Before these existed, five screens had five
slightly different dashed boxes and three had three different red boxes, which met the rule in
letter only. Using `EmptyState` and `ErrorPanel` is how a screen satisfies it.

---

## 3. The primitives

Eleven shadcn/ui components at `components/ui/`: `badge`, `button`, `card`, `dialog`, `input`,
`label`, `select`, `skeleton`, `sonner`, `table`, `textarea`.

Reach for these before hand-rolling. A `<button className="rounded-xl bg-brand px-4 py-3 ...">`
is a `Button` that has drifted.

`skeleton` matters specifically: CLAUDE.md asks for **skeleton loaders during AI generation,
not spinners**, because a spinner says "something is happening" and a skeleton says "and here
is the shape of what is coming".

---

## 4. Navigation already exists — do not write a second one

| Component                         | Where                                  |
| --------------------------------- | -------------------------------------- |
| `ClientNav`                       | `components/workspace/client-nav.tsx`  |
| `SidebarNav`                      | `components/workspace/sidebar-nav.tsx` |
| `MobileNav`                       | `components/workspace/mobile-nav.tsx`  |
| `ClientSwitcher`, `SignOutButton` | same directory                         |

`ClientNav` uses `useParams` rather than parsing the pathname, and has a `bar` variant for the
mobile header where the sidebar is hidden. A second nav component was written independently in
#42, which collided with this one as an add/add conflict.

**Do not add an entry to `SECTIONS` before the route exists.** A link to a route with no
`page.tsx` renders in every client workspace and resolves to a 404.

---

## 5. A screen, start to finish

This is `app/(app)/c/[clientId]/pillars/page.tsx` on `main`, which is worth reading in full as
the pattern: a server component that queries, then hands plain data to a client component.

```tsx
import { createClient } from '@/lib/supabase/server'
import { PageHeader } from '@/components/page-header'
import { PillarsList, type Pillar } from './pillars-list'

export default async function PillarsPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params
  const supabase = await createClient()

  const { data: pillars } = await supabase
    .from('pillars')
    .select('id, name, description, r3_objective, evidence')
    .eq('client_id', clientId)
    .order('sort_order')

  return (
    <div className="max-w-3xl">
      <PageHeader eyebrow="Strategy" title="R3 Strategy Engine" description="…" />
      <PillarsList clientId={clientId} pillars={(pillars ?? []) as Pillar[]} />
    </div>
  )
}
```

Four things in that file are the house pattern:

- `params` is a **Promise** and is awaited — this is Next.js 16
- the query is **scoped by `client_id`**, always, with no exception
- the page is a **server component**; `'use client'` goes on the interactive child, not the page
- data is fetched on the server and passed down, not fetched in the browser

---

## 6. Before you start a screen

- Does a route already exist for it? `find app -name page.tsx`
- Is anyone else building it? `gh pr list`
- Is `main` merged into your branch? See the Branches section in CLAUDE.md
- Does the screen have an empty state, a loading state and an error state? All three are
  required, not when there is time

---

## 7. If something is missing

If you need a component that does not exist, write it in `components/` so the next screen gets
it too, and use tokens inside it. If you need a colour that no token covers, raise it — that is
a change to `globals.css`, not a hex literal in one file.
