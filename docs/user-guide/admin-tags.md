# Tags

Tags are labels you put on people, like "Volunteer", "Board" or "Do not contact". They help you find groups of people and decide who gets which automatic email. Select **Tags** in the sidebar to see every tag in one place.

![The Tags page: one card per tag, with its colour and how many people have it](img/admin-tags/overview.png)

Each card shows the tag's name, how many people have it and, with small icons, how many automatic emails use it.

:::dev
- **Screen:** `src/app/admin/tags/TagsScreen.tsx` (cards in `src/app/admin/tags/parts.tsx`, new tag `NewTag.tsx`)
- **Data:** table `tags` (`name`, `color`); counts from RPC `tag_people_counts` (`countPeopleByTag` in `src/features/tags/queries.ts`, `supabase/migrations/20261202000300_tag_counts.sql`); email usage in `src/features/tags/usage.ts`
- **Order:** colour, then A to Z, everywhere tags show
- **More:** `docs/launch/backend-needed.md`
:::

## Make a new tag

1. Select **New tag** at the top right.
2. Type a **Name** and pick a **Colour**.
3. Select **Create tag**.

You can also make a tag while tagging someone in [People](./admin-people.md#tag-people): type a new name and press **Enter**.

![The New tag form, with a name and colours to choose from](img/admin-tags/make-a-new-tag.png)

:::dev
- **Action:** `createTag(name)` in `src/features/members/actions.ts` → RPC `create_tag` (a name that exists in another case reuses that tag), then `setTagColor` → `set_tag_color`
:::

## See who has a tag

Select the number of people on a tag's card (for example, **7 people**). **People** opens, showing only the people with that tag.

To see which automatic emails use a tag, select the small number beside the people count.

![A tag card: the number of people opens them in People](img/admin-tags/see-who-has-a-tag.png)

:::dev
- **Link:** `tagPeopleHref(name)` → `/admin/people?tags=<name>`; email links → `/admin/automatic-emails?email=<id>`
:::

## Rename a tag

1. Select the tag's name on its card.
2. Type the new name and press **Enter**.

The tag is renamed everywhere, and automatic emails that use it keep working. Select **Undo** in the message at the bottom if you didn't mean to.

:::dev
- **Action:** `renameTag(id, name)` → RPC `rename_tag`; emails store tag ids, so a rename never breaks them
- **Error:** a name that's taken shows on the field and nothing changes
:::

## Change a tag's colour

1. Select an empty part of the tag's card (its coloured background).
2. Pick a new colour.

Colours just make tags easier to spot. Tag names always show too, so no one relies on colour alone.

:::dev
- **Action:** `setTagColor(id, color)` → RPC `set_tag_color` (`supabase/migrations/20261121000000_tag_colors.sql`)
:::

## Delete a tag

1. Hover over the tag's card and select the bin at the top right.
2. Select **Delete tag** to confirm.

The tag comes off everyone who had it. This can't be undone.

If the bin is greyed out, an automatic email uses that tag. Remove the tag from those emails first, then delete it.

:::dev
- **Action:** `deleteTag(id)` → RPC `delete_tag` (refuses while an automatic email starts from it or lists it)
:::

## Common questions

**What's a good way to use tags?**
Use them for things you'll want to filter or email by: roles ("Volunteer", "Board"), events ("Ride for Refuge 2026") and preferences ("Do not contact").

**Do members see their tags?**
No. Tags are only visible to admins.

**How do I handle an organisation that has a membership?**
Make a tag for the organisation and add it to each person from that organisation.

## Related guides

- [People](./admin-people.md)
- [Automatic emails](./admin-automatic-emails.md)
