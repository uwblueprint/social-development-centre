# User guide

The admin portal's **Documentation** page (`/admin/documentation`) opens on a home page (search, common jobs, each section's tasks, and troubleshooting) and shows each `admin-*.md` file here as a guide. Readers are SDC staff and volunteers, so guides start from user journeys and are written for beginners.

**How to write or update a guide:** follow the `user-docs` skill, `.claude/skills/user-docs/SKILL.md`. It has the page structure, language rules, screenshot and diagram rules, the developer reference format and a checklist.

## Guides

| File | Guide |
|---|---|
| [admin-common-jobs.md](./admin-common-jobs.md) | Common jobs: the user journeys, start to finish |
| [admin-getting-started.md](./admin-getting-started.md) | Getting started: sign in, the sidebar, search, notifications |
| [admin-people.md](./admin-people.md) | People |
| [admin-outbox.md](./admin-outbox.md) | Outbox |
| [admin-automatic-emails.md](./admin-automatic-emails.md) | Automatic emails |
| [admin-tags.md](./admin-tags.md) | Tags |
| [admin-join-page.md](./admin-join-page.md) | Join page |
| [admin-payments.md](./admin-payments.md) | Payments |
| [admin-community-survey.md](./admin-community-survey.md) | Community survey |
| [admin-signup-links.md](./admin-signup-links.md) | Signup links |
| [admin-admins.md](./admin-admins.md) | Admins |
| [admin-settings.md](./admin-settings.md) | Settings |

The other files here (`emails-*.md`, `intake-form.md`, `member-survey.md`) are older drafts from before launch. They don't show in the portal.

## Format

Markdown extensions (parsed in `src/features/documentation/load.ts`):

- `<!-- search: … -->` under a heading: words people type to find it.
- `:::dev` … `:::`: the developer reference for a task. Only shows with **Settings → Developer mode** on; repo paths link to GitHub.
- `:::related` … `:::`: related guides as cards, `- [Title](./admin-x.md#heading) — why`.
- `:::diagram <name>` + caption + `:::`: a diagram from `src/features/documentation/DocsDiagrams.tsx`.
- `![alt](img/… "Caption")`: an image with a caption.

## Images

- **Screenshots:** `img/<guide>/<task>.png`, generated from demo data with `pnpm docs:screenshots` (one guide: `pnpm docs:screenshots admin-people`). Rerun after UI changes. Where the bundled Chromium doesn't match Playwright, set `PLAYWRIGHT_CHROMIUM_PATH`. Run it locally for the production font, since some sandboxes block Fontshare and fall back to Geist.
- **Diagrams:** React components in `src/features/documentation/DocsDiagrams.tsx`, placed with `:::diagram`.
