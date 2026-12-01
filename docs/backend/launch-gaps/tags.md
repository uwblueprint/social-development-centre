# Tags: launch gaps

Route `/admin/tags`. Page: `src/app/admin/tags/page.tsx`; screen: `src/app/admin/tags/TagsScreen.tsx`; queries: `src/features/tags/`.
Every tag in one list, ordered by colour then A to Z (`sortTags`), with how many people have it and which automatic emails use it, split by role. Each tag is renamed (click the name), recoloured (click the dot) and deleted in place; no side panel, search or colour filter, so the page keeps no URL state. Tags are managed only here: People no longer has a tag manager.

## Wired
- Tags: `listDirectoryTags()` (`src/features/members/queries.ts`), `tags.id, name, color`.
- People per tag: `countPeopleByTag()` (`src/features/tags/queries.ts`) calls `tag_people_counts()` (admin only; `20261202000300_tag_counts.sql`), which counts current members per tag in the database. A tag nobody has isn't returned and reads as 0. Same people People counts, so the two pages agree.
- Emails per tag: `listAutomaticEmails()` (name and `description`, shown in the hover card), read in the browser by `emailUsesByTag()` (`src/features/tags/usage.ts`) the way the email editor reads a rule: `trigger_tag_id` of a `tag_added` email is "Starts when added"; `conditions.only/require/never` are "Send to", "Must have", "Exclude", counted only while their row is in `conditions.rows`. Trashed emails don't count.
- Create, rename, recolour, delete: the existing actions in `src/features/members/actions.ts` (`createTag`, `renameTag`, `setTagColor`, `deleteTag`), unchanged. Create with a colour is `create_tag` then `set_tag_color`.
- Each of the three reads fails on its own: tags failing shows "Couldn't load tags"; people or emails failing shows a dash in that column on every row and one "Couldn't load …" line with Try again above the list.
- Links: People filtered by the tag (`/admin/people?tags=<name>`) and each email (`/admin/automatic-emails?email=<id>`).

## Needs backend
Nothing is hidden: everything on the page works on today's backend. One case is left:

1. **`delete_tag` and a published email's removed condition.** `delete_tag` (`20261202000300_tag_counts.sql`) counts a draft's `conditions.only/require/never` list only while its kind is in `conditions.rows`, as this page does, and strips the tag from every list it deletes past (drafts' removed conditions, trash). A published email's lists still always count: `automatic_email_matches()` reads the lists whatever `rows` says, so stripping one would change who a live email goes to. For a published email holding the tag in a list whose kind isn't in `rows`, the page still enables Delete and the click fails with "An automatic email uses this tag, so it can't be deleted". The editor empties a list when its row is removed, so this needs an email saved before `rows` existed. To close it, either make `automatic_email_matches()` ignore lists whose kind isn't in `rows` (then `delete_tag` can drop its `state = 'published'` checks), or count those lists on this page.

## Migrations this section needs
`20261121000000_tag_colors.sql` (`tags.color`, `set_tag_color`). Without it the colours read as grey and recolouring fails with "Couldn't save. Try again in a moment".
`20261202000300_tag_counts.sql` (`tag_people_counts`, the newer `delete_tag`). Without it the people counts fail to load ("Couldn't load people" with Try again).

## Copy to confirm
- Role names: "Starts when added", "Send to", "Must have", "Exclude" (the last three are the email editor's).
- Delete disabled: "An automatic email uses this tag, so it can't be deleted" / "Automatic emails use this tag, so it can't be deleted" (People's toast says "starts from this tag", which is only one of the cases).
- Accessible names on each row: "Rename {tag}", "Change colour of {tag}. {Colour}", "Delete {tag}", "Automatic emails using {tag}. {role}: {n} automatic emails, …".
- First use: "No tags yet" with "Tags group people. Automatic emails can use them to choose who gets an email".
- Delete confirm when the people count didn't load: "This removes it from everyone who has it".
- Create failing on the server: "Couldn't create the tag. Try again in a moment".
- "Created the {name} tag" toast.
