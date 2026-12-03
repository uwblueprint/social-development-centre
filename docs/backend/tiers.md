# Membership tiers: backend

Migration: `supabase/migrations/20261117000000_membership_tiers.sql`. Code: `src/features/tiers/`.

- **`tiers`**: `id`, `name`, `price_cad` (whole dollars a year, above 0), `position` (display order), `archived_at`/`archived_by` (soft delete). Unique name among rows where `archived_at is null`. Seeded with Gold 50, Silver 25, Bronze 10.
- **`memberships.tier_id`** (nullable, no cascade) and `tier_chosen_at`.
- Writes go through `security definer` functions: `add_tier`, `update_tier`, `archive_tier`, `reorder_tiers`, `tier_members` (admins only, `42501` otherwise) and `list_offered_tiers`, `my_tier_id`, `choose_tier` (members). Admins read `tiers` directly through RLS.
- A tier's people get a `tier_chosen` row in `member_events` (with `tier_id` and `tier_name`, kept so history reads right after a rename or delete). It appears on the person's timeline with the tier's name.

## Where tiers are edited

On the Join page (`/admin/join-page`). The editor's tier list publishes with the page's content in one call, `publish_join_page(p_content, p_tiers)` (`20261128000400_join_page.sql`). It applies the list through `archive_tier` (tiers left out), `add_tier` (new ones, placed last) and `update_tier`, in one transaction. It takes 1 to 6 tiers and doesn't reorder them. Old `/admin/payments?tab=tiers` links redirect there.

A removed tier is archived: people on it keep it and keep paying, and new members can't choose it. A new price applies to new members only, because each tier and price has its own PayPal plan.

## How a tier gets charged

Joining at `/join` charges the chosen tier through PayPal ([join.md](./join.md)):
- **`tier_plans`** (`20261130000000_join.sql`): `tier_id`, `price_cad`, `live`, `paypal_plan_id`. One PayPal plan per tier, price and environment, made the first time someone picks that tier at that price.
- **Renames reach PayPal.** Publishing the Join page with a tier renamed gives that tier's PayPal plans in the current environment the new name (`<name> membership`), after the publish has been saved (`renameTierPlans` in `src/features/payments/plans.ts`, PayPal's "Update plan"). Only the plan's name changes, never its price. If PayPal can't be reached or refuses, the tier keeps its new name here, the plan keeps its old one in PayPal, and the server log says which plan (each PayPal request gets 5 seconds, the whole pass 20); it is tried again the next time that tier is renamed. The PayPal product ("SDC membership") is shared by every tier and PayPal doesn't allow renaming a product.
- **`subscriptions.tier_id`**: the tier the subscription pays for. `complete_join` copies it to `memberships.tier_id` and writes the `tier_chosen` event.

People shows each person's tier (`tierLabel`, `src/app/admin/people/`).

## Not used any more

- **`TiersSection`** (the old Settings section, with `addTier`, `updateTier`, `deleteTier`, `reorderTiers`, `getTierMembers`) isn't mounted anywhere.
- **`/tiers`** is gone (1 Dec): the page, `TierPicker` and `chooseTier` were removed, because members don't sign in. The database functions behind it, `choose_tier`, `list_offered_tiers` and `my_tier_id`, are still there but nobody can call them (`20261202000600_retire_tier_picker.sql`): signed-in users could, which let a member with no tier give themselves one without paying.

## Not built yet

- Undo for a removed tier (`unarchive_tier`), and editing an archived tier: [gaps/payments.md](../launch/gaps/payments.md).
- Gifted membership behaves like a tier on demo data and is hidden on real data: [gaps/gifted-memberships.md](../launch/gaps/gifted-memberships.md).
