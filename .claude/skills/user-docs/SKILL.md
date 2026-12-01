---
name: user-docs
description: Write or update the user-facing guides in the admin portal's Documentation tab (docs/user-guide/admin-*.md) - beginner-friendly task steps, highlighted screenshots, simple diagrams, and a developer reference that only shows with Developer mode on. Use when asked to document a feature, add or refresh help docs, update screenshots, or after a UI change that makes a guide wrong.
---

# User docs for the Potluck admin portal

The Documentation tab (`/admin/documentation`) renders every `docs/user-guide/admin-*.md` file as one tab. Readers are SDC staff and volunteers: not technical, often new, sometimes on a phone at an event. Developers read the same page with **Settings → Developer mode** on, which reveals a backend reference under each task.

This skill is the house style, distilled from the help centres people already know (Claude Help Center, Google's help and developer style guide, Ramp, Mozilla SUMO, Adobe and Avaya documentation standards). Follow it exactly so every guide reads the same.

## 1. Before you write

1. Open the page yourself (`NEXT_PUBLIC_DEMO_DATA=1 pnpm dev`, then `/admin/<section>`). Click every button you will describe. Copy labels exactly as they appear on screen.
2. Read the real behaviour, not the design: the feature's server actions (`src/features/<feature>/actions.ts`), the RPCs they call (`supabase/migrations/*`), `docs/backend/<feature>.md`, `docs/launch/backend-needed.md` (what is hidden in production) and `docs/launch/qa-test-plan.md` (every flow and edge case, with expected messages).
3. Never document something hidden in production (check `docs/launch/backend-needed.md`). If demo data shows it but production hides it, leave it out.
4. List the tasks people come to the page to do. Each becomes one section. Order them by how often people do them, most common first; rare or destructive tasks (delete, remove) go last.

## 2. Page structure (every guide)

```markdown
# <Sidebar label>                       ← becomes the tab label; not shown in the page

<One sentence: what this page is for, in the reader's words.> <One sentence: where to find it.>

![<Alt text describing the screen>](img/admin-<section>/overview.png)

## <Task as a goal: "Add a person">
<Optional one-line why/when.>

1. Select **<Exact label>**.
2. ...

<What happens next, in one or two sentences.>

![<Alt text>](img/admin-<section>/<task-slug>.png)

> **Tip:** <optional shortcut or good-to-know>

:::dev
<backend reference, see section 5>
:::

## Common questions
**<Question in the reader's words?>**
<Short answer.>

## Related guides
- [<Guide name>](./admin-<other>.md)
```

Rules that come from the research:

- **Titles are goals, not screens.** "Unsubscribe someone who asks", not "Unsubscribe dialog". No "How to" prefix. Sentence case.
- **Open with a definition, then the picture.** One overview screenshot per page, right under the intro (Adobe: full-page captures only at the start of a task or for orientation).
- **Numbered steps, one action each, no nesting.** Start each step with a verb. Max ~6 steps; split longer tasks.
- **Bold every on-screen label, exactly as written**: **Add person**, **More actions** (⋯). Bold the whole path once for menus: **⋯ → Cancel membership**. Don't bold anything else; use plain words for emphasis.
- **Say what happens after.** The reader should know what success looks like ("They appear at the top of the list and their panel opens").
- **Say what can go wrong and how to fix it**, using the real message text from the app ("If you see **That email had already changed**, someone else got there first; the list refreshes on its own.").
- **Name limits and permanence plainly.** If something can't be undone, say so before the step that does it.
- **Callouts are rare and typed.** Use a blockquote starting with **Tip:**, **Good to know:** or **Heads up:** (for permanent or risky actions). At most one per section.
- **End with Common questions and Related guides.** Questions are written the way a staff member would ask them in Slack.

## 3. Language

- Write for someone using a computer program like this for the first time. Grade 6–8 reading level.
- Say "select" for clicks and taps (works on phone and desktop). Say "the panel" for the side sheet, "the ⋯ menu" for More actions.
- Use the product's words: **people/person** (not member records), **tag**, **automatic email**, **Outbox**, **Join page**. Never "row", "modal", "RPC", "database", "token", "webhook", "cron" outside dev blocks.
- "You" is the admin. "They" for the person being acted on. Never guess pronouns.
- Times: "about 10:30 am" for the daily send (Waterloo Region time).
- Short sentences. One idea each. No filler ("simply", "just", "easily").

## 4. Screenshots and diagrams

**Screenshots** are generated, never hand-made, so they can be refreshed after any UI change:

1. Add a `Shot` to `scripts/docs-screenshots.ts` for each task: `guide` = the file name without `.md`, `slug` = the task heading slug, `url` = the page with any view state in the query string, `act` = clicks that get the screen into the state the step describes (open dialogs and menus; **never submit**), `target` = the one control the step tells them to use (it gets the accent outline), `region` = what to crop to.
2. Run `pnpm docs:screenshots admin-<section>` (uses demo data; starts `pnpm dev` if needed; set `PLAYWRIGHT_CHROMIUM_PATH` if the bundled browser doesn't match). If demo data shows something production hides, hide it in the shot (`hideFields`, `hideCards`, `hide`) or crop it out. Output: `docs/user-guide/img/<guide>/<slug>.png`, 2x, compressed under 200 KB.
3. Reference with `![alt](img/<guide>/<slug>.png)`. Alt text says what the screen shows and what's highlighted.

Screenshot rules: one per task, placed after the steps; crop to the part that matters plus enough context to find it (Minnesota/UVM guidance); highlight exactly one control; skip screenshots for trivial steps; never show real member data (demo data only).

**Diagrams** explain a flow that spans pages or time (e.g. automatic email → Outbox → sent). Only add one when the reader needs a mental model, not for a single screen. Add them to `scripts/docs-diagrams.py` and run `python3 scripts/docs-diagrams.py docs/user-guide/img/diagrams`: a vertical flow (it stays readable in the 60-character column and on a phone), plain-language labels, at most 5 steps, neutral boxes with the step the guide is about in the primary green. Each diagram gets alt text that states the whole flow in a sentence, so it works without the picture.

## 5. The developer reference (`:::dev`)

Each task ends with a `:::dev` block. It is hidden unless **Settings → Developer mode** is on, so beginners never see it. It lets a developer answer "why did that happen?" without digging. Format exactly:

```markdown
:::dev
- **Screen:** `src/app/admin/people/MemberSheet.tsx` (`/admin/people?person=<id>`)
- **Action:** `addPerson` in `src/features/members/actions.ts`
- **Database:** RPC `add_member` → tables `people`, `memberships`; logs to `member_timeline`
- **Side effects:** queues join emails (`email_sends`), notifies admins (`notify_admins`)
- **Errors:** `23505` → "Already on the list" on the email field
- **More:** `docs/backend/member-directory.md`
:::
```

- Only list things you verified in the code. Every path must exist (`ls` it). Every RPC name must appear in `supabase/migrations/`.
- Repo paths in backticks become GitHub links automatically.
- No headings inside `:::dev` (they would leak into "On this page").
- Include URL state (`?person=`, `?tab=`) so devs can reproduce a view from a link.

## 6. Wiring a new guide

- File name `docs/user-guide/admin-<section>.md`, where `<section>` matches the sidebar route (`/admin/<section>`). Add it to `TAB_LABEL` in `src/features/documentation/DocumentationPage.tsx` in sidebar order, and give it the sidebar icon in `GUIDE_ICON` (`DocumentationTabs.tsx`).
- Link between guides with `./admin-<other>.md` or `./admin-<other>.md#<heading-slug>`; they open the right tab.

## 7. Check before you push

- [ ] Every label matches the screen; every task tried by hand in the demo.
- [ ] Nothing hidden in production is described.
- [ ] Each task: goal title, numbered steps, result sentence, screenshot, `:::dev` block.
- [ ] No jargon outside dev blocks (search the file for: modal, row, RPC, database, token, webhook, cron, click).
- [ ] Screenshots regenerated and under 200 KB; all image links resolve.
- [ ] Open `/admin/documentation` with Developer mode off (no dev blocks) and on (dev blocks visible), at 1280px and 360px.
- [ ] `pnpm check` passes.
