**The complete, checked list of everything the backend still needs is [backend-needed.md](../backend-needed.md), page by page. It wins wherever this folder disagrees.**

# Admin portal: what each section still needs

This is the backend handoff for the admin portal at `/admin`, one file per section. Every screen is the PM's latest design. Each one reads and writes Supabase wherever a backend exists. Anything without a backend is hidden in production and never faked. Each file says what's connected, what's hidden, and the copy to confirm:

| Section | File | Route |
|---|---|---|
| People | [people.md](./people.md) | `/admin/people` |
| Tags | [tags.md](./tags.md) | `/admin/tags` |
| Outbox | [outbox.md](./outbox.md) | `/admin/outbox` |
| Payments | [payments.md](./payments.md) | `/admin/payments` |
| How payments and tiers connect to everything else | [payments-connections.md](./payments-connections.md) | Payments, People, Automatic emails, Join, Cancel |
| PayPal: gifted memberships, tier plans, payments not linked to a person (checklist) | [gifted-memberships.md](./gifted-memberships.md) | public `/join`, `/admin/join-page`, `/admin/payments`, `/admin/people`, `/admin/automatic-emails`, `/admin/outbox`, the PayPal webhook |
| Automatic emails | [automatic-emails.md](./automatic-emails.md) | `/admin/automatic-emails` |
| Signup links | [signup-links.md](./signup-links.md) | `/admin/signup-links` |
| Join page and tiers | [join-page.md](./join-page.md) | `/admin/join-page`, public `/join` |
| The public join flow | [../../backend/join.md](../../backend/join.md) | public `/join`, `/join/thank-you` |
| Admins and Settings | [settings-admins.md](./settings-admins.md) | `/admin/admins`, `/admin/settings` |
| Notifications (the bell) | [notifications.md](./notifications.md) | every admin page |
| Community survey | [../../backend/community-survey.md](../../backend/community-survey.md) | `/admin/community-survey`, public `/survey/<token>` |
| Unsubscribe page (live; reason question hidden) | [../../backend/unsubscribe.md](../../backend/unsubscribe.md) | public `/unsubscribe/<token>` |

Product decisions from the 27 Nov client meeting (annual membership, no pause, cancels take effect immediately, and more) are in [client-meeting-2026-11-27.md](../client-meeting-2026-11-27.md). What was promised on the 1 Dec call is in [checklist.md](../checklist.md).

## Fix before launch, most urgent first

The order of work is [backend-needed.md, section 21](../backend-needed.md#21-order-of-work). The blockers, in short:

1. **Apply the migrations** in order: [migrations.md](../migrations.md). Until they're applied, a page that needs one shows its error state with Try again.
2. **Delete doesn't delete.** People's Delete only removes the membership. The dialog promises that notes, tags and activity are deleted. Spec: `delete_people` in [backend-needed.md](../backend-needed.md), section 2, item 1.
3. **Manual payments with a tier and a method**, counted on Payments: section 2, item 2 and section 6, item 4 there.
4. **The PayPal fee is never back-filled**, so Raised shows a dash for that range permanently: section 17, item 4 there.
5. **Email safety:** a retried send ignores a new unsubscribe, overlapping runs can double-send, and the footer has no mailing address: section 16 there.
6. **The member's cancellation email:** [checklist.md](../checklist.md), "From the 1 Dec call".
7. **One sandbox join** before live PayPal keys, and `memberships.ends_at` moved by payments: section 8 there.

Every other item in the section files is a missing feature. Those parts are hidden in production until their backend lands.

## How the frontend decides between real and demo data

`src/lib/demoData.ts`:

- **Production with Supabase keys:** always real data, always sign-in. No State lab, no demo data, even if `NEXT_PUBLIC_DEMO_DATA` is set by mistake.
- **`NEXT_PUBLIC_DEMO_DATA=1` in `pnpm dev`:** demo data plus the State lab (with Developer mode on in Settings), for reviewing screens.
- **No Supabase keys** (`pnpm dev` without `.env.local`, tests, or the shareable demo deployment): demo data and no sign-in. There's nothing to protect.

Connecting a hidden feature means two things:
1. Load its data in the page's server loader.
2. Remove the `DEMO_DATA &&` (or `real ? undefined`, or `data.live`) guard around it.

Each section file names the guard and the file.
