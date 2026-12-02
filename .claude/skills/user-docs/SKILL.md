---
name: user-docs
description: Write or update the user-facing guides in the admin portal's Documentation page (docs/user-guide/admin-*.md) - journey-first guides in beginner language, with troubleshooting, worked examples, captioned screenshots and diagrams, related-guide cards, search keywords, and a developer reference that only shows with Developer mode on. Use when asked to document a feature, add or refresh help docs, add a troubleshooting entry, update screenshots, or after a UI change that makes a guide wrong.
---

# User docs for the Potluck admin portal

The Documentation page (`/admin/documentation`) opens on a home page: a search box, **Common jobs** (user journeys), each sidebar section's tasks, and **Something went wrong?** (every troubleshooting entry). Each `docs/user-guide/admin-*.md` file is one guide page. Readers are SDC staff and volunteers: not technical, often new, and often arriving because something went wrong. Developers read the same pages with **Settings → Developer mode** on, which reveals a backend reference under each task.

This skill is the house style, distilled from help centres people already know (Claude Help Center, Stripe, Ramp, Google's developer style guide, Mozilla SUMO, Adobe and Avaya documentation standards). Follow it so every guide reads the same.

## 1. Before you write

1. Open the page yourself (`NEXT_PUBLIC_DEMO_DATA=1 pnpm dev`, then `/admin/<section>`). Click every button you'll describe. Copy labels exactly as they appear.
2. Read the real behaviour, not the design: server actions (`src/features/<feature>/actions.ts`), the RPCs they call (`supabase/migrations/*`), `docs/backend/<feature>.md`, `docs/launch/backend-needed.md` (hidden in production) and `docs/launch/qa-test-plan.md` (every flow, edge case and error message).
3. Read what staff actually asked: client meeting notes (`docs/client-meetings/`, and the client asks folded into `docs/launch/backend-needed.md`) and the team's meeting recordings if you have them. They give the journeys, the words people search with, and the workarounds staff were told. **Never mention meetings in the docs:** write the outcome as plain fact.
4. Never describe something hidden in production as available. If a part of the page shows on demo data only, say plainly that it isn't available yet and what to do instead.

## 2. Journeys first

People come to do a job ("get ready for the AGM"), not to learn a screen. So:

- **`admin-common-jobs.md`** holds the journeys: one `##` per job, start to finish, across sections, linking to each guide's detailed steps. These lead the home page. Add a journey whenever staff describe a job that touches more than one section.
- **Section guides** (`admin-<section>.md`, one per sidebar item) hold the tasks, in the order of the journeys that use them, most common first; destructive tasks (delete, remove) go last.
- Edge cases and errors support the journeys. Put them in a short **If something goes wrong** list under the task, and in the guide's **Troubleshooting** section. Don't let them crowd out the steps.

## 3. Page structure (section guides)

```markdown
# <Sidebar label>                         ← the page title

<What this section is for, in the reader's words. Where to find it.>

![<alt>](img/admin-<section>/overview.png "<caption>")

## Parts of the page                       ← optional table: Part | What it's for | Good to know
<!-- search: words people type to find this -->

## <Task as a goal: "Add a person">
<!-- search: add member, new person, cash, e-transfer -->
<Use this when… (one line).>
1. Select **<Exact label>**.
2. …
<What happens next.>
![<alt>](img/…png "<caption>")
**If something goes wrong**
- **<Symptom or message>:** <cause>. <Fix.>
:::dev
<backend reference, section 7>
:::

## Troubleshooting
### <Symptom in the reader's words: "Someone didn't get an email">
<!-- search: didn't get, not received, missing email -->
<Check this, then this. The fix.>

## Related guides
:::related
- [<Title>](./admin-<guide>.md#<heading>) — <Why it's relevant from here.>
:::
```

For a page made of parts (like the Join page), each part gets a `##` with: **What it does**, **Why it matters**, the steps, and **Watch out for** (edge cases, errors and fixes, and any workaround staff should know).

## 4. Writing rules

- **Titles are goals or symptoms, not screens.** "Unsubscribe someone who asks"; "Someone didn't get an email". No "How to". Sentence case.
- **Numbered steps, one action each, no nesting**, starting with a verb. About 6 steps at most.
- **Bold every on-screen label exactly as written**: **Add person**, **More actions** (⋯). Nothing else in bold except the lead-in of a definition list.
- **Say what happens after**, and what success looks like.
- **Quote real error messages** from the code, then say the cause and the fix.
- **Be complete where people look things up.** When a screen shows a list of states or line types (Activity lines, Outbox labels, alert types, columns), give a table with every one and what it means. Never a partial comma-separated list.
- **Give worked examples where people can get it wrong**, like a table of sample people and who gets an email under each rule. Add a short **Common mistakes** list.
- **Name limits and permanence plainly**, before the step that does it.
- **State workarounds as fact** ("Recording cash payments isn't available yet. Keep your own record for now."), never as history.
- **Callouts are rare and typed:** a blockquote starting **Tip:**, **Good to know:** or **Heads up:** (risky or permanent). At most one per section.
- **Language:** grade 6–8, short sentences, "select" (not click), the product's words (person, tag, automatic email, Outbox), never "row", "modal", "RPC", "database", "token", "webhook" or "cron" outside dev blocks. "They" for the person acted on. "About 10:30 am" for the daily send.

## 5. Search

The home page search runs in the browser (`src/features/documentation/search.ts`): every `##` task, every journey and every `###` under **Troubleshooting** or **Common questions** is one result. It forgives small typos and expands staff words with the `SYNONYMS` list (bounced → couldn't send; refund → chargeback; voting list → AGM).

- Under each heading, add `<!-- search: … -->` with 4–8 words or phrases people would actually type, including the wrong-but-common ones (cancel when they mean unsubscribe, "Mailchimp", "CRM").
- Add a synonym group to `SYNONYMS` when staff use a word the guides never do. Keep groups specific.
- The optional AI answer (`src/app/api/docs/ask/route.ts`, needs `ANTHROPIC_API_KEY`) only sees the top search matches, so good keywords also make better answers.

## 6. Screenshots, diagrams and captions

**Screenshots** are generated, never hand-made:

1. Add a `Shot` to `scripts/docs-screenshots.ts`: `guide` (file name without `.md`), `slug`, `url` (with view state in the query string), `act` (open dialogs and menus; **never submit**), `target` (the one control the step names; it gets the accent outline), `region` (what to crop to). Hide demo-only controls with `hideFields`, `hideCards` or `hide`, or crop them out.
2. Run `pnpm docs:screenshots admin-<section>` (demo data; set `PLAYWRIGHT_CHROMIUM_PATH` if the bundled browser doesn't match). Output: `docs/user-guide/img/<guide>/<slug>.png`, under 200 KB.
3. Reference with `![alt](img/<guide>/<slug>.png "Caption")`. Alt text says what's on screen; the caption says what to notice.

**Diagrams** are React components in `src/features/documentation/DocsDiagrams.tsx`, drawn with the kit (the app's own badges and status words, both themes, real text). Place one with:

```markdown
:::diagram email-journey
<Caption: what the diagram answers, in one sentence.>
:::
```

Only draw a diagram that answers a question staff ask ("when will it send?", "what's the difference between cancel and delete?"). Show the real states and the branches where things go wrong, not a generic row of numbered boxes. Highlight a box only if the caption says why. Every diagram has a caption.

## 7. The developer reference (`:::dev`)

Each task ends with a `:::dev` block, hidden unless **Developer mode** is on:

```markdown
:::dev
- **Screen:** `src/app/admin/people/MemberSheet.tsx` (`/admin/people?person=<id>`)
- **Action:** `addPerson` in `src/features/members/actions.ts` → RPC `add_member`
- **Database:** tables `people`, `memberships`; logs `member_timeline`
- **Errors:** duplicate email → error on the Email field
- **More:** `docs/backend/member-directory.md`
:::
```

Only list what you verified: every path must exist and every RPC must appear in `supabase/migrations/`. Repo paths in backticks link to GitHub. No headings inside.

## 8. Wiring and links

- A new guide: `docs/user-guide/admin-<id>.md`, added to `GUIDES` in `src/features/documentation/load.ts` (label and sidebar group) and to `GUIDE_ICON` in `DocumentationTabs.tsx` (the sidebar's icon).
- Link to another guide with `./admin-<id>.md#<heading-slug>`, within a guide with `#<heading-slug>`.
- Every heading copies a link to itself when selected, so admins can share a section. Keep headings stable once published.

## 9. Check before you push

- [ ] Every label matches the screen; every task tried in the demo.
- [ ] Nothing hidden in production is described as available.
- [ ] Journeys updated in `admin-common-jobs.md` if the change affects one.
- [ ] Each task: goal title, search keywords, steps, result, **If something goes wrong** where it matters, screenshot with caption, `:::dev`.
- [ ] Lists of states or line types are complete tables; tricky rules have worked examples.
- [ ] Troubleshooting entries titled by symptom, with search keywords.
- [ ] Related guides as `:::related` cards, each with a reason.
- [ ] No mention of meetings; no jargon outside dev blocks.
- [ ] Search the home page for 3 phrases a staff member would type; the right section comes first.
- [ ] Developer mode off (no dev blocks) and on (blocks show), at 1280px and 360px. `pnpm check` passes.
