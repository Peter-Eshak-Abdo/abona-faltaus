<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Working in this repository

`CLAUDE.md` is the full guide for every agent, whatever its name: commands, layout, invariants, conventions, gotchas. Read
it before changing code. (Claude Code loads it by itself; it imports this file.) Then, by need:

| You want to… | Read |
| --- | --- |
| know what runs where, the data schemas, the caches | `docs/ARCHITECTURE.md` |
| continue the work: what is done, what is open, the next steps | `docs/HANDOFF.md` |
| change readings / Bible texts / voices and models / push / the look | `docs/KATAMEROS.md`, `docs/BIBLE_TEXTS.md`, `docs/AI_MODEL_ROUTER.md`, `docs/NOTIFICATIONS.md`, `docs/design-system.md` |
| know what must keep working | `docs/EDGE_CASES_200.md`, `docs/USER_STORIES_200.md` |

Before you say that something is done: `npm run type-check && npm run lint && npm test && npm run build`, then the browser
script that covers it against `npx next start -p 3100`.

Liturgical content has its own rule: **take it from a source, never from memory.** The order of a service comes from the
parish's decks, a reading from the lectionary table, the words of Scripture from the site's Bibles. When the sources
disagree, write the question down for a priest (`docs/HANDOFF.md`) instead of choosing silently.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
