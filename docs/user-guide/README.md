# User guide

The admin portal's **Documentation** tab (`/admin/documentation`) renders every `admin-*.md` file here as one tab, in sidebar order. Readers are SDC staff and volunteers, so guides are written for beginners: one section per task, numbered steps, a screenshot, and what to do if something goes wrong.

**How to write or update a guide:** follow the `user-docs` skill, `.claude/skills/user-docs/SKILL.md`. It has the page structure, language rules, screenshot and diagram rules, the developer reference format and a checklist.

## Guides

| File | Tab |
|---|---|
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

## Developer reference

A block between `:::dev` and `:::` is the developer reference for a task: the screen, server action, RPCs and tables behind it. It only shows with **Settings → Developer mode** on. Repo paths in backticks inside it link to GitHub.

## Images

- **Screenshots:** `img/<guide>/<task>.png`, generated from demo data with `pnpm docs:screenshots` (one guide: `pnpm docs:screenshots admin-people`). Rerun after UI changes. Where the bundled Chromium doesn't match Playwright, set `PLAYWRIGHT_CHROMIUM_PATH`. Run it locally for the production font, since some sandboxes block Fontshare and fall back to Geist.
- **Diagrams:** `img/diagrams/*.svg`, generated with `python3 scripts/docs-diagrams.py docs/user-guide/img/diagrams`.
