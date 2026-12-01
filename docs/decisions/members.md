# Members: product decisions

Superseded on 30 Nov 2026: cancelling ends the membership at once (#104), not only the payment, and members no longer sign in (24 Nov) or get a sign-in link when added; they choose a tier when they join and pay through PayPal (#106), see [../backend/member-directory.md](../backend/member-directory.md#cancelling) and [../backend/join.md](../backend/join.md).

Decisions behind the interim Members page (`/admin/community`). The Member Directory replaces it; its
decisions are in [directory.md](directory.md).

## 1. One kind of member, no paid tier
- **Decision (Jesse, 21 Oct 2026, following the Decision Log of 6 Oct: "Membership and email subscription are separate states"):** there is no general/paying split. Everyone with a membership is a member and can sign in at `/login`. The **Paying members** page became **Members**.
- **Why:** the platform doesn't take or track payments (Auth Requirements), and complimentary Ride for Refuge members are members too. Donors are tagged instead ("$1,000+", "Paid 2026"), which Automatic Emails can read. Email subscription is its own state and never ends a membership.
- **Data:** existing general members stay members.
- **Status:** the Decision Log marks this "Needs validation" with SDC. If SDC wants a paid tier back, it returns as a tag or a column, not a second kind of member.
- **Update (19 Nov 2026, in progress on `icema/payments`):** membership payments through PayPal are being added, so "the platform doesn't track payments" no longer holds. It is still one kind of member: payment is a subscription on the member, not a tier. Cancelling a subscription stops payment but keeps the membership (27 Nov 2026, replacing "cancelling ends the membership"): they're a non-paying member, and resubscribing before their next billing date picks the same subscription back up. Two failed payments suspend it. Pending SDC's sign-off; see [../backend/payments.md](../backend/payments.md).

## 1a. Membership tiers return as a column (17 Nov 2026)
- **Decision:** members choose one tier (Gold $50, Silver $25, Bronze $10 to start; admins add, edit, delete and reorder them in Settings). This is the "column" option from decision 1: still one kind of member, with `memberships.tier_id` saying what they pay. The platform still doesn't take payments.
- **Soft delete:** a deleted tier gets `archived_at`. Members keep it and keep paying its price; new members can't choose it. There is no restore. Names must be unique only among tiers still offered, so "Gold" can be deleted and created again as a different row.
- **Price changes** apply to everyone on the tier, including members on a deleted tier.
- **One-time choice:** `/tiers` is shown once; a member who has a tier is sent home. Nothing checks the tier is "right" for them.
- **Backend:** see [../backend/tiers.md](../backend/tiers.md).

## 2. Adding a member emails a sign-in link
- **Decision (Jesse, 8 Oct 2026):** **Add member** sends the standard "Your SDC sign-in link" email (valid 1 hour; they can ask for another on the sign-in page).
- **Why:** it's the only email we can send today. It stands in for a designed welcome email, which needs the Send Email Hook (see [../auth.md](../auth.md#not-built-yet)).
- **Page:** Admin → Members → Add a member.

## 3. One form adds
- **Decision (8 Oct 2026):** the form takes **Full name** (optional) and **Email address**. A new address joins SDC's list as a member; someone already a member gets "This person is already a member." and nothing changes. An existing name is never overwritten.

## 4. Removing a member keeps them on the list
- **Decision (21 Oct 2026):** **Remove** asks "Remove {name} as a member?" and ends their membership. They stay on SDC's list with their tags, tag history and email subscription, and lose the members' area on their next page load. Adding them again starts a new membership with a new join date. No email yet.

## 5. Rows show sign-in status
- **Decision (assumption, 8 Oct 2026):** like Admins, each row shows **Invited** (hasn't signed in yet, with **Resend link**) or **Active** (has signed in). The Member Directory's own columns replace these when it lands.
- **No search yet:** about 150 members fit on one A–Z page. Revisit if the list outgrows that.
