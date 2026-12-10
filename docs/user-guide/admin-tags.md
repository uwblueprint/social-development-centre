# Tags

Tags are labels you put on people, like **Volunteer**, **Board** or **Do not contact**. They let you find a group in **People** and decide who gets which [automatic email](./admin-automatic-emails.md). Select **Tags** in the sidebar to see every tag in one place.

![The Tags page: one card per tag, with its colour and how many people have it](img/admin-tags/overview.png "Each card shows a tag and how many people have it.")

Each card shows the tag's name, how many people have it, and small icons with how many automatic emails use it (to start, send to, require or exclude).

**Tags that work well at SDC** show how someone paid (**Paid cash**), their role (**Volunteer**, **Board**), an event (**Fall fair 2026**), a group (**Organisation**, **Leadership donor**) or a preference (**Do not contact**). Members never see their tags.

:::dev
- **Screen:** `src/app/admin/tags/TagsScreen.tsx` (cards in `parts.tsx`, new tag `NewTag.tsx`)
- **Data:** table `tags` (`name`, `color`); counts from RPC `tag_people_counts` (`supabase/migrations/20261202000300_tag_counts.sql`); email usage in `src/features/tags/usage.ts`
:::

## Make a new tag
<!-- search: new tag, create tag, add tag, label -->

1. Select **New tag** at the top right.
2. Type a **Name** and pick a **Colour**.
3. Select **Create tag**.

You can also make one while tagging someone in [People](./admin-people.md#tag-people): type a new name and press **Enter**.

![The New tag form, with a name and colours to choose from](img/admin-tags/make-a-new-tag.png "Give a new tag a name and a colour.")

:::dev
- **Action:** `createNewTag(name)` → RPC `create_new_tag` (a name that exists in any case is refused as taken), then `set_tag_color`
:::

## See who has a tag
<!-- search: who has tag, people with tag, list by tag, emails using tag -->

Select the number of people on a card (like **7 people**). **People** opens, showing only them. To see which automatic emails use a tag, select the small number beside it.

![A tag card: the number of people opens them in People](img/admin-tags/see-who-has-a-tag.png "Select the people count to see who has the tag.")

## Rename or recolour a tag
<!-- search: rename tag, change tag name, colour, color, recolour -->

- **Rename:** select the tag's name on its card, type the new name and press **Enter**. It changes everywhere, and automatic emails keep working. Select **Undo** in the message if you didn't mean to.
- **Recolour:** select an empty part of the card (its coloured background) and pick a colour. Colours just help you spot tags; the name always shows too.

A name that's already taken shows an error, and nothing changes.

:::dev
- **Actions:** `renameTag` → RPC `rename_tag` (emails store tag ids, so a rename never breaks them); `setTagColor` → `set_tag_color`
:::

## Delete a tag
<!-- search: delete tag, remove tag, clean up tags -->

1. Hover over the card and select the bin at the top right.
2. Select **Delete tag**.

The tag comes off everyone who had it. This can't be undone.

:::dev
- **Action:** `deleteTag` → RPC `delete_tag` (refuses while an automatic email uses it)
:::

## Troubleshooting

### The bin is greyed out
<!-- search: can't delete tag, delete disabled, tag in use -->

An automatic email uses this tag. Hover over the bin to see why, select the small email number on the card to see which emails, remove the tag from them, then delete it.

### I tagged people and emails appeared in the Outbox
<!-- search: tagging sent emails, unexpected emails, outbox filled up -->

An automatic email starts when that tag is added. That's expected. If you didn't want them, delete them in the [Outbox](./admin-outbox.md#stop-one-email-from-going-out) before 10:30 am.

### Two tags mean the same thing
<!-- search: duplicate tags, merge tags, same tag twice -->

Tags can't be merged. Tag everyone who has the old one with the other one (filter **People** by the old tag, select all, add the other tag), then delete the old one.

> **Watch out:** adding the other tag counts as a new tag for each of those people. Any automatic email that starts when that tag is added will go to all of them. Check **Automatic emails** first, and check the **Outbox** after tagging.

## Related guides

:::related
- [Tag people](./admin-people.md#tag-people) — Add tags to one person or many.
- [Choose who gets an email](./admin-automatic-emails.md#choose-who-gets-an-email) — This explains how tags pick an email's audience, with examples.
- [Handle an organisation's membership](./admin-common-jobs.md#handle-an-organisations-membership) — Use a tag for an organisation's representatives.
:::
