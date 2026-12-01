# Tags: launch gaps

Route `/admin/tags`. Page: `src/app/admin/tags/page.tsx`; screen: `src/app/admin/tags/TagsScreen.tsx`; queries: `src/features/tags/`.
Every tag in one list, ordered by colour then A to Z (`sortTags`), with how many people have it and which automatic emails use it, split by role. Each tag is renamed (click the name), recoloured (click the dot) and deleted in place; no side panel, search or colour filter, so the page keeps no URL state. Tags are managed only here: People no longer has a tag manager.

## Wired
- Tags: `listDirectoryTags()` (`src/features/members/queries.ts`), `tags.id, name, color`.
- People per tag: `countPeopleByTag()` (`src/features/tags/queries.ts`) reads every `memberships` row with its person's `member_tags.tag_id`, page by page, and counts in the server. It counts current members only; People also lists cancelled people (#104), so a tag's People link leaves Cancelled out on real data (`EVERY_MEMBERSHIP` in `parts.tsx`) and the two pages agree.
- Emails per tag: `listAutomaticEmails()` (name and `description`, shown in the hover card), read in the browser by `emailUsesByTag()` (`src/features/tags/usage.ts`) the way the email editor reads a rule: `trigger_tag_id` of a `tag_added` email is "Starts when added"; `conditions.only/require/never` are "Send to", "Must have", "Exclude", counted only while their row is in `conditions.rows`. Trashed emails don't count.
- Create, rename, recolour, delete: the existing actions in `src/features/members/actions.ts` (`createTag`, `renameTag`, `setTagColor`, `deleteTag`), unchanged. Create with a colour is `create_tag` then `set_tag_color`.
- Each of the three reads fails on its own: tags failing shows "Couldn't load tags"; people or emails failing shows a dash in that column on every row and one "Couldn't load …" line with Try again above the list.
- Links: People filtered by the tag (`/admin/people?tags=<name>`) and each email (`/admin/automatic-emails?email=<id>`).

## Needs backend
Nothing is hidden: everything on the page works on today's backend. Three things to do for scale and correctness:

1. **Count RPC (scale).** `countPeopleByTag` reads one row per member to count. Fine for hundreds, slow for tens of thousands. Add:
   - `tag_people_counts() returns table (tag_id uuid, people integer)`, `security definer`, `is_admin()` check.
   - `select mt.tag_id, count(distinct mt.person_id) from member_tags mt join memberships m on m.person_id = mt.person_id group by mt.tag_id`.
   - Then `countPeopleByTag` becomes one `rpc("tag_people_counts")` call returning `Record<tag_id, people>`.
2. **Counting cancelled people.** To include them, change the count and `EVERY_MEMBERSHIP` together ([backend-needed.md](../backend-needed.md), section 3, item 2).
3. **`delete_tag` and removed condition rows.** `delete_tag` returns `in_use` when a non-trashed email has the tag in `conditions.only/require/never`, even when that condition's row was removed from `conditions.rows` (the editor ignores it, so the email doesn't really use the tag). The page disables Delete only for the uses it can see, so in that case Delete fails with "An automatic email uses this tag, so it can't be deleted". Fix: check `conditions -> 'rows' ? '<kind>'` alongside each list in `delete_tag`, and strip the tag from those leftover lists.

## Migrations this section needs
`20261121000000_tag_colors.sql` (`tags.color`, `set_tag_color`). Without it the colours read as grey and recolouring fails with "Couldn't save. Try again in a moment".

## Copy to confirm
- Role names: "Starts when added", "Send to", "Must have", "Exclude" (the last three are the email editor's).
- Delete disabled: "An automatic email uses this tag, so it can't be deleted" / "Automatic emails use this tag, so it can't be deleted" (People's toast says "starts from this tag", which is only one of the cases).
- Accessible names on each row: "Rename {tag}", "Change colour of {tag}. {Colour}", "Delete {tag}", "Automatic emails using {tag}. {role}: {n} automatic emails, …".
- First use: "No tags yet" with "Tags group people. Automatic emails can use them to choose who gets an email".
- Delete confirm when the people count didn't load: "This removes it from everyone who has it".
- Create failing on the server: "Couldn't create the tag. Try again in a moment".
- "Created the {name} tag" toast.
