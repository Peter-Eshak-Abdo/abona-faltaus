# Design system

The live tokens are the CSS variables in `app/globals.css`. Tailwind 4 reads only the CSS: `tailwind.config.ts`
is **not loaded** (there is no `@config` directive), so the Material 3 colours listed there never reach the
build. They are kept as the record of the Stitch palette; change colours in `globals.css`.

## Stitch

The Stitch project (`stitch.google.com/projects/5259467096908633474`) needs a Google sign-in and could not be
read from the automated audit, so this pass aligned every screen with the local tokens below, which already
carry the Stitch palette (burgundy primary, gold accent, warm surfaces). To check a screen against Stitch,
export it from the Stitch project (PNG or code) and compare with the live page at both audit sizes
(1440×900 and 390×844). These screens matter most:

| Screen | Route | What to compare |
| --- | --- | --- |
| Home | `/` | Hero, Agpeya hours strip, widget cards |
| Liturgy reader | `/liturgies`, `/tasbeha` | Role colours, paper, page controls |
| Hymns | `/al7an` | Player, list, season chips |
| Bible reader | `/bible` | Reading canvas, chapter navigation |
| Readings | `/readings` | Day header, reading cards |
| Chat | `/chat` | Message bubbles, composer |
| Icon generator | `/icon-generator` | Style cards, result frame |
| Settings | `/settings` | Switch rows, theme picker |

## Themes

`<html>` carries one of three theme classes. Each defines the same semantic variables:

| Variable | Light (`:root`) | Dark (`.dark`) | Gold (`.gold`) |
| --- | --- | --- | --- |
| `--background` | `#E7D0AE` parchment | `#121214` | `#1C150C` |
| `--foreground` | `#2D1E18` | `#F4F4F5` | `#FEF6E4` |
| `--card` | `#FDFBF7` | `#1E1E24` | `#271E11` |
| `--primary` | `#6B1124` burgundy | `#EAB308` gold | `#D4AF37` gold |
| `--accent` | `#B45309` | `#F59E0B` | `#4A381C` |
| `--muted-foreground` | `#574438` (6.1:1) | `#A1A1AA` | `#D4B483` |

Use the semantic utilities (`bg-background`, `bg-card`, `text-foreground`, `text-muted-foreground`,
`bg-primary text-primary-foreground`, `border-border`, `ring-ring`) instead of fixed palettes such as
`zinc-*`, `stone-*` or `neutral-*`, so all three themes work.

### Material 3 names

Screens built from Stitch use M3 class names. `@theme` maps them onto the semantic variables, so they follow
the theme too:

| M3 utility | Resolves to |
| --- | --- |
| `primary`, `on-primary-container` | `--primary`, `--primary-foreground` |
| `primary-container` | `--primary-container`, else `--primary` |
| `secondary-fixed` | `--secondary-fixed`, else `#ffe088` |
| `surface-container-lowest` … `-highest` | `--card` mixed towards `--muted` (lowest = card, highest = muted) |
| `surface-variant` | `--secondary` |
| `on-surface`, `on-surface-variant` | `--foreground`, `--muted-foreground` |

These used to point at themselves (`--color-primary: var(--color-primary)`), which made every `bg-primary`
invalid. Don't define a `--color-*` token in terms of itself.

## Liturgical roles

The Mass and Tasbeha reader (`.lr-root`) colours each speaker. The text colour carries the role and the
background tint repeats it; the role name is also printed, so colour is never the only cue.

| Role | Light text / tint | Dark and gold text |
| --- | --- | --- |
| Priest `--role-priest` | `#7a1630` / none | `#f4a9b8` |
| Deacon `--role-deacon` | `#174a8b` / `#e4f1fd` | `#96c8ff` |
| People `--role-people` | `#6e5200` / `#fff5bf` | `#f3d572` |
| Reader `--role-reader` | `#24603a` / `#e5f3e8` | `#9fdcae` |
| All `--role-all` | `#5b4a42` / none | `#d6cfc8` |

`--lr-paper` is the page colour (`#fffdf8` in light, the card colour otherwise) and `--lr-scale` is the
reader's text size.

## Type

Four fonts are self-hosted by `next/font` in `app/[locale]/layout.tsx`:

- **Vazirmatn**: Arabic UI and body (`font-arabic` and the default).
- **Plus Jakarta Sans**: Latin UI.
- **Libre Caslon Text**: English liturgical text.
- **Noto Sans Coptic**: all Coptic (`font-coptic`, `font-coptic-ui`).

Arabic liturgical text uses `font-naskh`: Noto Naskh Arabic, declared once in `app/[locale]/layout.tsx`. The Coptic
face is an `@font-face` in `app/globals.css` (`public/fonts/noto-sans-coptic.woff2`); pages whose main text is Coptic
render `<CopticFontPreload />`. Don't declare a font in a page: its CSS is preloaded with every prefetched link.

Coptic is real Unicode (U+2C80–U+2CFF, plus U+03E2–U+03EF for the Coptic letters in the Greek block). Mark it
with `lang="cop" dir="ltr"` so screen readers and line breaking treat it correctly. Text typed for legacy ASCII Coptic fonts
(CS Coptic, Avva Shenouda) is converted with `ensureUnicodeCoptic` (`lib/coptic-legacy.ts`), and the stored hymn
texts are already converted; don't add text that depends on those fonts.

## Building a page

Every route is made of the same parts (`components/shell`):

| Part | Use |
| --- | --- |
| `PageHeader` | Sticky header: back, the page's `<h1>`, `actions`, the site menu; `children` is a second row (tabs, filters) |
| `PageShell` | Page width (`sm`, `md`, `lg`, `xl`) and spacing |
| `SurfaceCard`, `SectionHeading` | One card look: `rounded-2xl`, `border`, `shadow-sm` |
| `Button`, `Input`, `Badge`, `Switch` (`components/ui`) | Controls; `variant="outline"` is the secondary button |
| `PillTabs` | A choice among a few options |
| `Modal` | A dialog; a bottom sheet on phones |
| `EmptyState`, `ErrorState` | Nothing here / it failed, with Retry |

**Loading.** Each route has a `loading.tsx` with `<PageSkeleton variant="…">`; parts of a page use
`<SectionSkeleton>`. `<CopticLoader />` is for waits with no known shape: one of six drawings at random, still when
motion is reduced. The server always renders the still cross, so the random choice cannot break hydration.

**Fixed colours** (`amber-500`, `zinc-800`…) are refused by `__tests__/lib/design-system.test.ts`. The exceptions are
listed there: colours people choose as content (slide, form and box themes, quiz answers), QR sheets, the projector
page and the candle scene.

## Rules

- Logical properties only (`ms-`, `pe-`, `text-start`), so RTL and LTR both work.
- Controls are at least 36 px (`min-h-9`, `size-9`), 44 px for primary touch targets; toggles expose
  `aria-pressed` or use `<Switch>`.
- Every icon-only control has an `aria-label`; every `<select>` and input has a label.
- Text contrast is at least 4.5:1 (3:1 for 18 px bold and up). `scripts/ux-audit.mjs` checks contrast, names,
  tap sizes and legacy Coptic on every route.
- Merge class names with `cn()` from `@/lib/utils` (tailwind-merge), so a caller's `className` overrides a
  variant instead of fighting it.
