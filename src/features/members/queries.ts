import "server-only";
import { displayName } from "@/features/people/person";
import { createClient } from "@/lib/supabase/server";
import { BILLING_STATUSES, isBilling } from "@/features/payments/types";
import { dayKey } from "@/lib/date";
import type {
  DirectoryPerson,
  DirectoryTag,
  EmailHistoryEntry,
  MemberDetail,
  MemberRow,
  NoteRevision,
  PersonPayment,
  SendStatus,
  Subscription,
  TagSummary,
  TimelineEntry,
  TimelineKind,
} from "./types";

function subscriptionOf(person: { unsubscribed_at: string | null; bounced_at: string | null }): Subscription {
  return person.unsubscribed_at ? "unsubscribed" : person.bounced_at ? "bounced" : "subscribed";
}

/** A–Z by name, or email when there's no name. About 150 people, so no paging yet. */
export async function listMembers(): Promise<MemberRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("memberships")
    .select(
      "joined_at, ends_at, person:people!person_id(id, email, first_name, last_name, full_name, created_at, first_signed_in_at, unsubscribed_at, bounced_at, member_tags!member_tags_person_id_fkey(tag:tags(id, name)))",
    );
  if (error) throw error;

  return data
    .map(({ joined_at, ends_at, person }) => ({
      id: person.id,
      name: person.full_name,
      firstName: person.first_name,
      lastName: person.last_name,
      email: person.email,
      addedAt: person.created_at,
      hasSignedIn: person.first_signed_in_at !== null,
      joinedAt: joined_at,
      endsAt: ends_at,
      tags: person.member_tags.map(({ tag }) => tag).sort((a, b) => a.name.localeCompare(b.name)),
      subscription: subscriptionOf(person),
    }))
    .sort((a, b) => displayName(a).localeCompare(displayName(b), "en", { sensitivity: "base" }));
}

/** Every tag, A–Z, with how many members have it. */
export async function listTags(): Promise<TagSummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("tags").select("id, name, member_tags(count)").order("name");
  if (error) throw error;
  return data.map((tag) => ({ id: tag.id, name: tag.name, memberCount: tag.member_tags[0]?.count ?? 0 }));
}

/** Everything on one member's page, or null if they aren't a member. */
export async function getMember(personId: string): Promise<MemberDetail | null> {
  const supabase = await createClient();
  const [person, timeline, emails, notes, referrals, referredBy, edits] = await Promise.all([
    supabase
      .from("people")
      .select(
        "id, email, first_name, last_name, full_name, first_signed_in_at, unsubscribed_at, unsubscribe_reason, bounced_at, bounce_detail, memberships(joined_at, ends_at, join_emails), membership_cancellations!membership_cancellations_person_id_fkey(joined_at, cancelled_at), member_tags!member_tags_person_id_fkey(tag:tags(id, name))",
      )
      .eq("id", personId)
      .is("deleted_at", null)
      .maybeSingle(),
    supabase.from("member_timeline").select("*").eq("person_id", personId).order("at", { ascending: false }),
    supabase.from("member_email_history").select("*").eq("person_id", personId).order("send_at", { ascending: false }),
    supabase
      .from("member_notes")
      .select("id, body, created_at, created_by, updated_at, updated_by")
      .eq("person_id", personId)
      .is("deleted_at", null)
      .order("created_at", { ascending: false }),
    supabase
      .from("referrals")
      .select("id, referred_email, referred_first_name, referred_last_name, created_at, joined_at, referred_id")
      .eq("referrer_id", personId)
      .order("created_at", { ascending: false }),
    supabase
      .from("referrals")
      .select("referrer:people!referrer_id(id, email, full_name)")
      .eq("referred_id", personId)
      .maybeSingle(),
    supabase
      .from("person_edits")
      .select("kind, was, by_person_id, at")
      .eq("person_id", personId)
      .order("at", { ascending: false })
      .order("id", { ascending: false }),
  ]);
  for (const result of [person, timeline, emails, notes, referrals, referredBy, edits]) {
    if (result.error) throw result.error;
  }
  const p = person.data;
  // Someone who cancelled keeps their panel, with the dates of the membership they ended.
  const cancelled = p?.membership_cancellations.sort((a, b) => b.cancelled_at.localeCompare(a.cancelled_at))[0];
  const membership = p?.memberships ?? (cancelled && { joined_at: cancelled.joined_at, ends_at: null, join_emails: false });
  if (!p || !membership) return null;

  // Names for whoever wrote notes or tagged them, in one lookup.
  const authorIds = [
    ...new Set([
      ...(timeline.data ?? []).map((t) => t.by_person_id),
      ...(notes.data ?? []).flatMap((n) => [n.created_by, n.updated_by]),
      ...(edits.data ?? []).map((e) => e.by_person_id),
    ]),
  ].filter((id): id is string => id !== null);
  const names = await namesById(supabase, authorIds);
  const edited = (edits.data ?? []).map(
    (e): TimelineEntry => ({
      at: e.at,
      kind: e.kind === "email" ? "email_edited" : "name_edited",
      tagName: null,
      referralId: null,
      noteId: null,
      sendId: null,
      emailStatus: null,
      body: e.was,
      by: e.by_person_id ? (names.get(e.by_person_id) ?? null) : null,
      edited: false,
    }),
  );

  return {
    id: p.id,
    email: p.email,
    firstName: p.first_name,
    lastName: p.last_name,
    fullName: p.full_name,
    joinedAt: membership.joined_at,
    endsAt: membership.ends_at,
    joinEmails: membership.join_emails,
    hasSignedIn: p.first_signed_in_at !== null,
    subscription: subscriptionOf(p),
    unsubscribeReason: p.unsubscribe_reason,
    bounceDetail: p.bounce_detail,
    tags: p.member_tags.map(({ tag }) => tag).sort((a, b) => a.name.localeCompare(b.name)),
    referredBy: referredBy.data?.referrer
      ? { id: referredBy.data.referrer.id, name: referredBy.data.referrer.full_name, email: referredBy.data.referrer.email }
      : null,
    referrals: (referrals.data ?? []).map((r) => ({
      id: r.id,
      email: r.referred_email,
      name: [r.referred_first_name, r.referred_last_name].filter(Boolean).join(" ") || null,
      createdAt: r.created_at,
      joinedAt: r.joined_at,
      personId: r.referred_id,
    })),
    notes: (notes.data ?? []).map((n) => ({
      id: n.id,
      body: n.body,
      createdAt: n.created_at,
      createdBy: n.created_by ? (names.get(n.created_by) ?? null) : null,
      editedAt: n.updated_at,
      editedBy: n.updated_by ? (names.get(n.updated_by) ?? null) : null,
    })),
    timeline: [
      ...(timeline.data ?? []).map(
        (t): TimelineEntry => ({
          at: t.at!,
          kind: t.kind as TimelineKind,
          tagName: t.tag_name,
          referralId: t.referral_id,
          noteId: t.note_id,
          sendId: t.send_id,
          emailStatus: t.email_status as SendStatus | null,
          body: t.body,
          by: t.by_person_id ? (names.get(t.by_person_id) ?? null) : null,
          edited: t.edited ?? false,
        }),
      ),
      ...edited,
    ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)),
    emails: (emails.data ?? []).map(
      (e): EmailHistoryEntry => ({
        sendId: e.send_id!,
        emailName: e.email_name!,
        startedBy: e.started_by,
        startedByTag: e.started_by_tag,
        status: e.status as SendStatus,
        notSentReason: e.not_sent_reason,
        sendAt: e.send_at!,
        sentAt: e.sent_at,
        couldNotSend: e.could_not_send ?? false,
        subject: e.subject,
        edited: e.edited ?? false,
      }),
    ),
  };
}

/** Earlier versions of a note, newest first. */
export async function getNoteRevisions(noteId: string): Promise<NoteRevision[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("member_note_revisions")
    .select("body, written_by, written_at")
    .eq("note_id", noteId)
    .order("written_at", { ascending: false });
  if (error) throw error;
  const names = await namesById(
    supabase,
    data.map((r) => r.written_by).filter((id): id is string => id !== null),
  );
  return data.map((r) => ({
    body: r.body,
    writtenBy: r.written_by ? (names.get(r.written_by) ?? null) : null,
    writtenAt: r.written_at,
  }));
}

async function namesById(supabase: Awaited<ReturnType<typeof createClient>>, ids: string[]) {
  if (ids.length === 0) return new Map<string, string>();
  const { data, error } = await supabase.from("people").select("id, email, full_name").in("id", ids).is("deleted_at", null);
  if (error) throw error;
  return new Map(data.map((p) => [p.id, p.full_name ?? p.email]));
}


// ---------- the People page (src/app/admin/people) ----------

/** PostgREST returns at most 1,000 rows a request, so lists that grow with the membership are read in pages. */
const PAGE = 1000;

async function everyRow<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < PAGE) return out;
  }
}

/** Everyone on the People list with what the list shows: tags (in the order an admin put them, then the order they were added), tier, payments, who referred them. */
export async function listDirectory(): Promise<{ people: DirectoryPerson[]; payments: PersonPayment[] }> {
  const supabase = await createClient();
  const personColumns =
    "id, email, first_name, last_name, unsubscribed_at, deleted_at, member_tags!member_tags_person_id_fkey(added_at, position, tag:tags(id, name))";
  const [members, cancellations, payments, referrals, failing, live] = await Promise.all([
    everyRow((from, to) =>
      supabase
        .from("memberships")
        .select(`person_id, joined_at, ends_at, tier:tiers(id, name), person:people!person_id(${personColumns})`)
        .order("person_id")
        .range(from, to),
    ),
    everyRow((from, to) =>
      supabase
        .from("membership_cancellations")
        .select(`id, joined_at, cancelled_at, tier:tiers(id, name), person:people!membership_cancellations_person_id_fkey(${personColumns})`)
        .order("cancelled_at", { ascending: false })
        .order("id")
        .range(from, to),
    ),
    listPayments(),
    everyRow((from, to) =>
      supabase
        .from("referrals")
        .select("id, referred_id, referrer:people!referrer_id(email, full_name)")
        .not("referred_id", "is", null)
        .order("id")
        .range(from, to),
    ),
    // Failed PayPal payments, for the link that fixes them (People → Payments).
    everyRow((from, to) =>
      supabase
        .from("subscriptions")
        .select("id, person_id, status, update_token")
        .in("status", ["payment_problem", "suspended"])
        .order("id")
        .range(from, to),
    ),
    everyRow((from, to) => supabase.from("subscriptions").select("person_id, status, cancel_at, next_billing_at").in("status", BILLING_STATUSES).order("id").range(from, to)),
  ]);
  const billed = new Set(live.filter(isBilling).map((s) => s.person_id));
  const today = dayKey(new Date().toISOString());
  const renewsOn = new Map(
    live.flatMap((s) => (s.status === "active" && s.person_id && s.next_billing_at && dayKey(s.next_billing_at) >= today ? [[s.person_id, dayKey(s.next_billing_at)] as const] : [])),
  );
  const problemOf = new Map(
    failing.flatMap((s) =>
      s.person_id ? [[s.person_id, { status: s.status as "payment_problem" | "suspended", updateToken: s.update_token }] as const] : [],
    ),
  );

  const referrerOf = new Map<string, string>();
  for (const r of referrals) {
    if (r.referred_id && r.referrer && !referrerOf.has(r.referred_id)) {
      referrerOf.set(r.referred_id, r.referrer.full_name ?? r.referrer.email);
    }
  }

  // Cancelled people are listed once, by their latest cancellation, unless they've rejoined.
  const listed = new Set(members.map((m) => m.person_id));
  const left = cancellations.filter(({ person }) => {
    if (listed.has(person.id) || person.deleted_at) return false;
    listed.add(person.id);
    return true;
  });

  return {
    people: [...members.filter((m) => !m.person.deleted_at).map((m) => ({ ...m, cancelled_at: null })), ...left.map((c) => ({ ...c, ends_at: null }))].map(({ joined_at, ends_at, cancelled_at, tier, person }) => ({
      id: person.id,
      firstName: person.first_name,
      lastName: person.last_name,
      email: person.email,
      joinedAt: joined_at,
      endsAt: ends_at,
      renewsOn: (ends_at && renewsOn.get(person.id)) || null,
      unsubscribedAt: person.unsubscribed_at,
      tags: person.member_tags
        .map(({ added_at, position, tag }) => ({ id: tag.id, name: tag.name, addedAt: added_at, position }))
        .sort((a, b) => (a.position ?? Infinity) - (b.position ?? Infinity) || a.addedAt.localeCompare(b.addedAt) || a.name.localeCompare(b.name))
        .map(({ id, name, addedAt }) => ({ id, name, addedAt })),
      referredBy: referrerOf.get(person.id) ?? null,
      tier: tier ? { id: tier.id, name: tier.name } : null,
      cancelledAt: cancelled_at,
      paymentProblem: problemOf.get(person.id) ?? null,
      payPalLive: billed.has(person.id),
    })),
    payments,
  };
}

/**
 * Payments matched to a person, chargebacks included (negative, so a sum is what SDC kept, as on Payments); one
 * person's when `personId` is given. Canadian dollars only, as on Payments.
 */
export async function listPayments(personId?: string): Promise<PersonPayment[]> {
  const supabase = await createClient();
  const rows = await everyRow((from, to) => {
    let query = supabase
      .from("payments")
      .select("id, person_id, kind, amount_cents, currency, paid_at, created_at, method, note, paypal_transaction_id, tier:tiers(id, name)")
      .not("person_id", "is", null)
      .eq("currency", "CAD");
    if (personId) query = query.eq("person_id", personId);
    // Newest first, and on the same day the one recorded last first: People keeps this order within a day.
    return query.order("paid_at", { ascending: false }).order("created_at", { ascending: false }).order("id").range(from, to);
  });
  return rows.map((p) => ({
    id: p.id,
    personId: p.person_id!,
    kind: p.kind as PersonPayment["kind"],
    paypalTransactionId: p.paypal_transaction_id,
    amountCents: p.amount_cents,
    currency: p.currency,
    paidAt: p.paid_at,
    recordedAt: p.created_at,
    method: p.method as PersonPayment["method"],
    note: p.note,
    tier: p.tier ? { id: p.tier.id, name: p.tier.name } : null,
  }));
}

/** Every tag with its colour, A–Z. Falls back to no colours where the tag colours migration hasn't run yet. */
export async function listDirectoryTags(): Promise<DirectoryTag[]> {
  const supabase = await createClient();
  const withColor = await supabase.from("tags").select("id, name, color").order("name");
  if (!withColor.error) return withColor.data;
  // 42703: undefined column, i.e. 20261121000000_tag_colors isn't applied to this database.
  if (withColor.error.code !== "42703") throw withColor.error;
  const plain = await supabase.from("tags").select("id, name").order("name");
  if (plain.error) throw plain.error;
  return plain.data.map((t) => ({ ...t, color: null }));
}
