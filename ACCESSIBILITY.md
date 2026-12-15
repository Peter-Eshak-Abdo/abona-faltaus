# Accessibility · إمكانية الوصول

## Statement

Abouna Faltaous is used in church, at home and in Sunday school by people of every age: children
learning their first hymns, servants preparing lessons on a phone, and elders reading the Agpeya with
reading glasses or a screen reader. Our goal is that **every page meets the
[Web Content Accessibility Guidelines (WCAG) 2.1, level AA](https://www.w3.org/TR/WCAG21/)** in all
three languages: Arabic (right-to-left), English (left-to-right) and Coptic. That includes all 21
liturgical colour themes, in both light and dark mode.

This document describes what the app does today, how we test it, what is known not to work yet and
how to tell us about a barrier.

## Features

### Structure and navigation

- **Skip link.** The first element on every page is "تخطَّ إلى المحتوى الرئيسي / Skip to main content".
  It is invisible until it receives keyboard focus and moves focus to the page's single `<main>`.
- **Landmarks.** Each page has exactly one `<main id="main-content">`. The menu button in every page header
  opens a dialog with a labelled `<nav>`: all sections, the language and the info pages. There is no fixed
  bar at the bottom. Dialogs are `role="dialog"` with `aria-modal="true"` and an accessible name.
- **One `<h1>` per page.** Every route has a heading, generated from `lib/route-metadata.ts` when the
  page has no visible one. A guard test (`__tests__/lib/layout-guards.test.ts`) and the end-to-end sweep
  fail on a page without one.
- **Titles.** Each route has a unique `<title>` in the active language.

### Languages and bidirectional text (BiDi)

- `<html lang dir>` follows the locale: `ar`/`rtl`, `en`/`ltr`, `cop`/`ltr`.
- Coptic text (U+2C80–U+2CFF) inside Arabic pages is wrapped as `lang="cop" dir="ltr"` and rendered
  with the bundled Noto Sans Coptic font, so screen readers switch voice or spell the text instead of
  reading it as Arabic. `[lang="cop"]` and `[lang="en"]` runs get `unicode-bidi: isolate`, so a Latin or
  Coptic phrase never reorders the punctuation of the Arabic sentence around it.
- Layout uses logical CSS (`ms-`/`me-`, `ps-`/`pe-`, `start`/`end`), so the same component mirrors
  correctly in RTL and LTR. Direction arrows flip with the reading direction.

### Screen readers

- **Live regions** announce changes that happen without a page load:
  - quiz verdicts once the server has graded an answer ("إجابة صحيحة" / "إجابة خاطئة …"), including
    answers saved offline for later grading;
  - the AI assistant: the conversation is a `role="log"` region, with a status line while a reply is
    being prepared or streamed (`aria-busy` during streaming);
  - going offline and coming back online (the connection banner is `role="status"`);
  - reading-toolbar changes (the current text size and the keep-awake state).
- Icon-only buttons have an `aria-label`; decorative icons are `aria-hidden`.
- Images use meaningful `alt` text, or `alt=""` when decorative.

### Keyboard

Everything that works with a pointer works with a keyboard. Focus is always visible: a 3 px ring in the
theme's `--ring` colour, which has at least 3:1 contrast in every theme.

| Keys | Where | Action |
| --- | --- | --- |
| <kbd>Tab</kbd> / <kbd>Shift</kbd>+<kbd>Tab</kbd> | everywhere | Next / previous control; the first <kbd>Tab</kbd> reaches the skip link |
| <kbd>Enter</kbd> / <kbd>Space</kbd> | buttons, links, toggles | Activate |
| <kbd>Esc</kbd> | any dialog, the search, the reading toolbar | Close it and return focus to the control that opened it |
| <kbd>Ctrl</kbd>/<kbd>⌘</kbd>+<kbd>K</kbd> | everywhere | Open or close the site search |
| <kbd>→</kbd> <kbd>←</kbd>, <kbd>PageUp</kbd> / <kbd>PageDown</kbd>, <kbd>Space</kbd> | full-screen liturgy reading ("Flip mode") and presentations | Previous / next page or slide |
| <kbd>Enter</kbd> (<kbd>Shift</kbd>+<kbd>Enter</kbd>: new line) | AI assistant message box | Send. On touch devices <kbd>Enter</kbd> adds a line; <kbd>Ctrl</kbd>/<kbd>⌘</kbd>+<kbd>Enter</kbd> always sends |

While a dialog is open, <kbd>Tab</kbd> stays inside it (a focus trap, `lib/use-modal-a11y.ts`). The
radix/shadcn dialogs and sheets behave the same way.

### Contrast across themes

The liturgical themes (feasts, fasts, Holy Week, Pascha, Kiahk and the annual tunes) are built from a
few seed colours by `buildPalette()` in `lib/liturgical-themes.ts`, which adjusts every derived token
until it meets its target ratio. `__tests__/lib/liturgical-themes.test.ts` checks all 21 themes in light
and dark mode:

| Pair | Minimum ratio |
| --- | --- |
| Body text on page and card backgrounds | **7:1** (AAA) |
| Muted and secondary text, and text on primary, accent and destructive fills | 4.5:1 |
| Focus ring against the page background | 3:1 |

The reading toolbar adds a one-tap light/dark switch for a sunlit church or a midnight Tasbeha.

### Reduced motion

- If the operating system asks for reduced motion (`prefers-reduced-motion: reduce`), CSS animations
  and transitions are cut to a single frame and smooth scrolling is turned off.
- **Reduced motion** in Settings or on `/accessibility` does the same for one person, whatever the system says.
- framer-motion follows both (`MotionConfig` in `app/providers.tsx`), so page transitions and dialogs keep
  their fade but drop movement and scaling.
- Decorative loops, like the floating hint on the home page, use `motion-safe:` utilities, so they
  never start in that case.

### Reading controls

The **Reading Comfort Toolbar** (the "Aa" button on the Mass, Tasbeha, Agpeya and Bible readers) offers:

- **Text size** from 90 % to 160 % in six steps. It scales the root font size, so all text grows
  together, and layouts reflow without horizontal scrolling up to 200 % browser zoom.
- **Line spacing**: normal, relaxed or loose.
- **Light/dark** toggle.
- **Keep screen awake** (Screen Wake Lock API) for reading through a whole Liturgy without the phone
  dimming. The lock is requested again when you return to the tab and released when you leave the
  reader. Browsers without the API show the button as unavailable, with an explanation.

The same choices, plus **Reading comfort** (plain background, more room), **High contrast** and the Coptic text
size, are in Settings, and the main ones on the public `/accessibility` page. They apply to the whole site before
the first paint (`lib/preferences.ts`).

Settings are saved on the device, and on the account when signed in. A blocked or corrupt storage value falls back to the defaults.
The liturgy reader also keeps its own column, font and display options.

### Audio and text-to-speech

- Hymn audio uses native `<audio controls>`, so it can be operated by keyboard and screen reader and
  shows the system media controls.
- Read-aloud (text-to-speech) has labelled Play / Pause / Stop buttons and announces its state through
  a live region. Only one source plays at a time: starting read-aloud pauses a hymn and vice versa.
- Nothing plays automatically. Sound starts only from a tap or a key press.

## Testing methodology

| Layer | Tool | When |
| --- | --- | --- |
| Static guards | Jest: `__tests__/lib/a11y.test.ts`, `layout-guards.test.ts`, `liturgical-themes.test.ts` | Every commit (CI) |
| Lint | `eslint-plugin-jsx-a11y` rules from `eslint-config-next`, zero warnings | Every commit (CI) |
| Automated audit | axe-core (WCAG 2.1 A/AA rules) and Lighthouse accessibility in headless Chrome, for core routes in `ar`, `en` and `cop`, mobile and desktop, light and dark (US-35 in `scripts/e2e-next-stage.mjs`) | Before each release |
| End-to-end | `scripts/e2e-smoke.mjs` fails on a page without `<h1>`, duplicate titles or console errors; `scripts/e2e-user-stories.mjs` exercises keyboard paths (skip link, dialogs, <kbd>Esc</kbd>) | Before each release |
| Keyboard | Manual pass: Tab through each core page, open and close every dialog, check that focus is visible and returns to the opener | Each release touching UI |
| Screen readers | NVDA + Firefox/Chrome (Windows), VoiceOver + Safari (macOS and iOS), TalkBack + Chrome (Android): Arabic page with an inline Coptic hymn, quiz answer feedback, chat streaming | Each release touching UI |
| Zoom and reflow | 200 % browser zoom and 320 px width: no horizontal scroll, no clipped text (US-45 checks the main pages) | Each release touching layout |

Target: a Lighthouse accessibility score of 95–100 and zero serious or critical axe violations on the
core routes (`/`, `/prayers`, `/bible`, `/agpeya`, `/liturgies`, `/tasbeha`, `/al7an`, `/exam`).

## Known limitations

- **Coptic pronunciation.** No screen reader ships a Coptic voice. Coptic text is marked
  `lang="cop"`, so readers spell it or skip it; use the Arabic transliteration column
  (`coptic_arabic`), shown next to the Coptic in the liturgy reader, to follow along.
- **Scanned hymn sheets.** Some hymn pages are images of handwritten or printed music. They have
  descriptive `alt` text, but the musical notation itself is not accessible.
- **Third-party content.** Embedded YouTube players and the OneSignal permission prompt follow their
  providers' accessibility.
- **AI answers.** Generated text is plain Markdown rendered as HTML. Very long answers are announced
  as one block when streaming ends.
- **Wake Lock** is unavailable in Firefox and in iOS before 16.4. There the screen follows the
  system's auto-lock setting.
- **Quizzes have time limits**: live games, group exams, and solo practice (30 seconds a question by
  default; the `time` value in the page address sets another number of seconds). There is no switch to
  turn the timer off yet (WCAG 2.2.1).

## Feedback and contact

If something is hard or impossible to use, we want to know:

1. **In the app:** open the [feedback page](https://abona-faltaus.vercel.app/review) (`/review`) and start your
   message with "إمكانية الوصول" / "Accessibility". Your e-mail is never shown publicly.
2. **On GitHub:** [open an issue](https://github.com/Peter-Eshak-Abdo/abona-faltaus/issues/new?labels=accessibility&title=%5Ba11y%5D%20)
   with the page address, your device and browser, any assistive technology you use (e.g. NVDA 2024.4,
   VoiceOver on iOS 18), what you expected and what happened.

We aim to acknowledge reports within **5 working days**. Barriers that block reading the Bible, the
Agpeya or the Liturgy are treated as release blockers.
