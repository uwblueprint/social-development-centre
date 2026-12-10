"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { sendCancellationEmails } from "@/features/cancel-membership/email";
import { appOrigin } from "@/lib/appOrigin";
import { requestOrigin } from "@/lib/requestOrigin";
import { requireAdmin } from "@/features/auth/session";
import { normalizeEmail, usableEmail } from "@/lib/email";
import type { ActionState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";
import { listPersonResponses } from "@/features/community-survey/queries";
import { cancelMemberSubscription } from "@/features/payments/actions";
import { LIVE_STATUSES } from "@/features/payments/types";
import { chunks, tagImported } from "./importTags";
import { getMember, listPayments } from "./queries";
import type { MemberDetail, PersonDetail } from "./types";

type NewMember = { fullName: string; email: string };

/**
 * Adds them to SDC's list if they're new and makes them a member. No sign-in link: members don't sign in
 * (the member self-serve page was ruled out, 23 Oct); join emails come from Automatic Emails.
 * Optional fields: `joinedAt` (YYYY-MM-DD, defaults to today) and `joinEmails` (checkbox, on by
 * default; off when backfilling existing members, so join emails don't go out).
 */
export async function addMember(_prev: ActionState<NewMember>, formData: FormData): Promise<ActionState<NewMember>> {
  await requireAdmin();
  const values = {
    fullName: String(formData.get("fullName") ?? "").trim(),
    email: String(formData.get("email") ?? ""),
  };
  const email = usableEmail(values.email);
  const notAnEmail: ActionState<NewMember> = {
    status: "error",
    fieldErrors: { email: "Enter an email address like name@example.org." },
    data: values,
  };
  if (!email) return notAnEmail;

  const supabase = await createClient();
  const { data: result, error } = await supabase.rpc("add_member", {
    p_email: email,
    p_full_name: values.fullName,
    p_joined_at: joinedAtFrom(formData),
    p_join_emails: joinEmailsFrom(formData),
  });
  if (error) {
    console.error("add_member failed:", error.message);
    return { status: "error", message: "We couldn’t add this member. Try again.", data: values };
  }
  if (result === "invalid_email") return notAnEmail;
  if (result === "already_member") {
    return { status: "error", fieldErrors: { email: "This person is already a member." }, data: values };
  }
  revalidatePath("/admin/people");
  return { status: "success", message: `Added ${values.fullName || email}.`, data: { ...values, email } };
}

/** They stay on SDC's list (tags, history, email subscription) and can't sign in to the members' area. */
export async function removeMember(personId: string): Promise<ActionState> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_member", { p_person_id: personId });
  if (error) {
    console.error("remove_member failed:", error.message);
    return { status: "error", message: "We couldn’t remove this member. Try again." };
  }
  revalidatePath("/admin/people");
  return { status: "success" };
}

/** One member's page, for the panel that opens from the list. */
export async function loadMember(personId: string): Promise<MemberDetail | null> {
  await requireAdmin();
  return getMember(personId);
}

/** Moves when their membership ends (YYYY-MM-DD), e.g. after a renewal. Not before they joined. */
export async function setMembershipEnd(personId: string, endsAt: string): Promise<ActionState> {
  await requireAdmin();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(endsAt)) return { status: "error", fieldErrors: { endsAt: "Choose a date." } };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_membership_end", { p_person_id: personId, p_ends_at: endsAt });
  if (error?.code === "22023") {
    return { status: "error", fieldErrors: { endsAt: "Choose a date on or after the day they joined." } };
  }
  if (error) return failed("set_membership_end", error);
  refresh(personId);
  return { status: "success" };
}

// ---------- shared ----------

/** A date field (YYYY-MM-DD) as the start of that day in Waterloo Region, or undefined for today. */
function joinedAtFrom(formData: FormData): string | undefined {
  const date = String(formData.get("joinedAt") ?? "");
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date} 00:00 America/Toronto` : undefined;
}

/** "Send join emails" is on unless the form says otherwise (`joinEmails` = "off"). */
function joinEmailsFrom(formData: FormData): boolean {
  return formData.get("joinEmails") !== "off";
}

function failed<Data = undefined>(what: string, error: { message: string }): ActionState<Data> {
  console.error(`${what} failed:`, error.message);
  return { status: "error", message: "Something went wrong. Try again." };
}

function refresh(personId?: string) {
  revalidatePath("/admin/people");
  if (personId) revalidatePath(`/admin/people/${personId}`);
}

// ---------- adding many ----------

export type AddMembersSummary = { added: number; alreadyMembers: string[]; notEmails: string[] };

/**
 * One member per line of `members`: "Name, email", "Name <email>", "email, Name" or just "email",
 * pasted or from a spreadsheet. Same `joinedAt` and `joinEmails` for all of them. Doesn't send sign-in
 * links: members ask for one on the sign-in page when they want it.
 */
export async function addMembers(
  _prev: ActionState<AddMembersSummary>,
  formData: FormData,
): Promise<ActionState<AddMembersSummary>> {
  await requireAdmin();
  const lines = String(formData.get("members") ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length === 0) {
    return { status: "error", fieldErrors: { members: "Add at least one email address." } };
  }

  const rows = lines.map(parseMemberLine);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("add_members", {
    p_members: rows.map(({ email, fullName }) => ({ email, full_name: fullName })),
    p_joined_at: joinedAtFrom(formData),
    p_join_emails: joinEmailsFrom(formData),
  });
  if (error) return failed("add_members", error);
  refresh();

  const summary: AddMembersSummary = {
    added: data.filter((r) => r.result === "added").length,
    alreadyMembers: data.filter((r) => r.result === "already_member").map((r) => r.email),
    notEmails: data.flatMap((r, i) => (r.result === "invalid_email" ? [lines[i]] : [])),
  };
  return { status: summary.added > 0 ? "success" : "error", data: summary };
}

function parseMemberLine(line: string): { email: string; fullName: string } {
  const words = line
    .replace(/mailto:/gi, " ")
    .replace(/[<>"()[\]]/g, " ")
    .split(/[\s,;]+/)
    // Quotes around a word ('jane@x.org') go; apostrophes inside a name (O'Neil) stay.
    .map((word) => word.replace(/^'+|'+$/g, ""))
    .filter(Boolean);
  const emails = words.filter((word) => normalizeEmail(word));
  // One member per line. A line with two addresses (or none) is reported back rather than guessed at.
  if (emails.length !== 1) return { email: line, fullName: "" };
  return { email: normalizeEmail(emails[0])!, fullName: words.filter((word) => word !== emails[0]).join(" ") };
}

// ---------- tags ----------

export async function createTag(name: string): Promise<ActionState<{ tagId: string }>> {
  await requireAdmin();
  if (!name.trim()) return { status: "error", fieldErrors: { name: "Enter a tag name." } };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_tag", { p_name: name });
  if (error) return failed("create_tag", error);
  refresh();
  return { status: "success", data: { tagId: data } };
}

/** The Tags page's New tag: never takes over a tag that exists. `message: "taken"` when another tag has the name. */
export async function createNewTag(name: string): Promise<ActionState<{ tagId: string }>> {
  await requireAdmin();
  if (!name.trim()) return { status: "error", fieldErrors: { name: "Enter a tag name." } };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_new_tag", { p_name: name });
  if (error) return failed("create_new_tag", error);
  refresh();
  if (!data) return { status: "error", message: "taken" };
  return { status: "success", data: { tagId: data } };
}

export async function renameTag(tagId: string, name: string): Promise<ActionState> {
  await requireAdmin();
  if (!name.trim()) return { status: "error", fieldErrors: { name: "Enter a tag name." } };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("rename_tag", { p_tag_id: tagId, p_name: name });
  if (error) return failed("rename_tag", error);
  if (data === "taken") return { status: "error", fieldErrors: { name: "Another tag already has this name." } };
  refresh();
  if (data === "gone") return { status: "error", message: "gone" };
  return { status: "success" };
}

/** Removes it from every member (each removal is logged) and deletes it. */
export async function deleteTag(tagId: string): Promise<ActionState> {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("delete_tag", { p_tag_id: tagId });
  if (error) return failed("delete_tag", error);
  // An automatic email starts from this tag: it can't be deleted until that email stops using it.
  if (data === "in_use") return { status: "error", message: "in_use" };
  refresh();
  return { status: "success" };
}

/** Tags many members at once; each one counts as its own "tag added" for automatic emails. */
export async function tagMembers(tagId: string, personIds: string[]): Promise<ActionState<{ changed: number }>> {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("tag_members", { p_tag_id: tagId, p_person_ids: personIds });
  if (error) return failed("tag_members", error);
  refresh(personIds.length === 1 ? personIds[0] : undefined);
  return { status: "success", data: { changed: data } };
}

export async function untagMembers(tagId: string, personIds: string[]): Promise<ActionState<{ changed: number }>> {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("untag_members", { p_tag_id: tagId, p_person_ids: personIds });
  if (error) return failed("untag_members", error);
  refresh(personIds.length === 1 ? personIds[0] : undefined);
  return { status: "success", data: { changed: data } };
}

/** Keeps the order a person's tags were dragged into: their tag ids, first to last. */
export async function setMemberTagOrder(personId: string, tagIds: string[]): Promise<ActionState> {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("set_member_tag_order", { p_person_id: personId, p_tag_ids: tagIds });
  if (error) return failed("set_member_tag_order", error);
  if (data !== "updated") return { status: "error", message: "Something went wrong. Try again." };
  refresh(personId);
  return { status: "success" };
}

/** Tags everyone whose email is in `emails` (pasted, one per line or comma-separated). */
export async function tagByEmails(
  tagId: string,
  emails: string,
): Promise<ActionState<{ changed: number; notFound: string[] }>> {
  await requireAdmin();
  const wanted = [...new Set(emails.split(/[\s,;]+/).map(normalizeEmail).filter((e): e is string => e !== null))];
  if (wanted.length === 0) return { status: "error", fieldErrors: { emails: "Add at least one email address." } };
  const supabase = await createClient();
  // Members only: an admin's or a removed member's address counts as not found.
  const { data: people, error } = await supabase
    .from("people")
    .select("id, email, memberships!inner(person_id)")
    .in("email", wanted)
    .is("deleted_at", null);
  if (error) return failed("tag lookup", error);
  const found = new Set(people.map((p) => p.email));
  const result = await tagMembers(tagId, people.map((p) => p.id));
  if (result.status === "error") return { status: "error", message: result.message };
  return { status: "success", data: { changed: result.data?.changed ?? 0, notFound: wanted.filter((e) => !found.has(e)) } };
}

// ---------- notes ----------

export async function addNote(personId: string, body: string): Promise<ActionState> {
  await requireAdmin();
  if (!body.trim()) return { status: "error", fieldErrors: { body: "Write something first." } };
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_note", { p_person_id: personId, p_body: body });
  if (error) return failed("add_note", error);
  refresh(personId);
  return { status: "success" };
}

/** The earlier text is kept and shows in the note's history. */
export async function editNote(personId: string, noteId: string, body: string): Promise<ActionState> {
  await requireAdmin();
  if (!body.trim()) return { status: "error", fieldErrors: { body: "Write something first." } };
  const supabase = await createClient();
  const { error } = await supabase.rpc("edit_note", { p_note_id: noteId, p_body: body });
  if (error) return failed("edit_note", error);
  refresh(personId);
  return { status: "success" };
}

/** Hidden, not erased: the row and its history stay in the database. */
export async function deleteNote(personId: string, noteId: string): Promise<ActionState> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_note", { p_note_id: noteId });
  if (error) return failed("delete_note", error);
  refresh(personId);
  return { status: "success" };
}

// ---------- referrals ----------

/** Records that this member referred someone. If that person becomes a member, it links up. */
export async function addReferral(referrerId: string, email: string, fullName: string): Promise<ActionState> {
  await requireAdmin();
  const normalized = normalizeEmail(email);
  if (!normalized) return { status: "error", fieldErrors: { email: "Enter an email address like name@example.org." } };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("add_referral", {
    p_referrer_id: referrerId,
    p_email: normalized,
    p_full_name: fullName,
  });
  if (error) return failed("add_referral", error);
  if (data === null) return { status: "error", fieldErrors: { email: "This referral is already recorded." } };
  refresh(referrerId);
  return { status: "success" };
}

// ---------- email subscription ----------

/** Stops every email to them, including ones waiting to go out. Only they can resubscribe. */
export async function unsubscribeMember(personId: string): Promise<ActionState> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("unsubscribe_member", { p_person_id: personId });
  if (error) return failed("unsubscribe_member", error);
  refresh(personId);
  return { status: "success" };
}

/** Existing unsubscribes from another tool (e.g. Mailchimp), one email per line or comma-separated. */
export async function importUnsubscribes(
  emails: string,
): Promise<ActionState<{ unsubscribed: number; already: number; remembered: number }>> {
  await requireAdmin();
  const list = [...new Set(emails.split(/[\s,;]+/).map(normalizeEmail).filter((e): e is string => e !== null))];
  if (list.length === 0) return { status: "error", fieldErrors: { emails: "Add at least one email address." } };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("import_unsubscribes", { p_emails: list });
  if (error) return failed("import_unsubscribes", error);
  refresh();
  return { status: "success", data: data[0] };
}

// ---------- the People page (src/app/admin/people) ----------

/** One person's panel: getMember plus their payments and survey answers. `data` is null when they aren't a member (any more). */
export async function loadPerson(personId: string): Promise<ActionState<PersonDetail | null>> {
  await requireAdmin();
  try {
    const [member, payments, survey] = await Promise.all([
      getMember(personId),
      listPayments(personId),
      listPersonResponses(personId).catch((error) => {
        console.error("loadPerson survey failed:", error instanceof Error ? error.message : error);
        return null;
      }),
    ]);
    return { status: "success", data: member ? { member, payments, survey } : null };
  } catch (error) {
    console.error("loadPerson failed:", error instanceof Error ? error.message : error);
    return { status: "error" };
  }
}

/** The person as stored after the add: someone already on record keeps their name, and an address that had unsubscribed starts unsubscribed. */
type AddedPerson = { personId: string; canUndo?: boolean; firstName?: string; lastName?: string; subscribed?: boolean };

/**
 * Add person (first name, last name, email). Returns their id so the panel can open on them. Join emails go out.
 * `canUndo` is false when remove_member would refuse to undo the add: they have a payment or a cancelled membership on record.
 */
export async function addPerson(
  firstName: string,
  lastName: string,
  email: string,
): Promise<ActionState<AddedPerson>> {
  await requireAdmin();
  const notAnEmail: ActionState<AddedPerson> = {
    status: "error",
    fieldErrors: { email: "Enter an email like name@example.com" },
  };
  const normalized = usableEmail(email);
  if (!normalized) return notAnEmail;
  const supabase = await createClient();
  const { data: result, error } = await supabase.rpc("add_member", {
    p_email: normalized,
    p_full_name: [firstName.trim(), lastName.trim()].filter(Boolean).join(" "),
    p_join_emails: true,
    p_first_name: firstName.trim(),
    p_last_name: lastName.trim(),
  });
  if (error) return failed("add_member", error);
  if (result === "invalid_email") return notAnEmail;
  const { data: person, error: lookup } = await supabase
    .from("people")
    .select("id, first_name, last_name, unsubscribed_at")
    .eq("email", normalized)
    .maybeSingle();
  /* Already added: their id comes back too, so a page that doesn't show them yet can read the list again and open them. */
  if (result === "already_member") return { status: "error", fieldErrors: { email: "This person is already added" }, data: person ? { personId: person.id } : undefined };
  if (lookup || !person) return failed("add_member lookup", lookup ?? { message: "not found" });
  refresh();
  const [cancelled, paid] = await Promise.all([
    supabase.from("membership_cancellations").select("id", { count: "exact", head: true }).eq("person_id", person.id),
    supabase.from("payments").select("id", { count: "exact", head: true }).eq("person_id", person.id),
  ]);
  const canUndo = !cancelled.error && !paid.error && cancelled.count === 0 && paid.count === 0;
  return {
    status: "success",
    data: { personId: person.id, canUndo, firstName: person.first_name ?? "", lastName: person.last_name ?? "", subscribed: !person.unsubscribed_at },
  };
}

export type PersonFields = { firstName: string; lastName: string; email: string };
export type UpdatePersonCode = "failed" | "session" | "first_name" | "email" | "email_taken" | "email_refused" | "admin_email_locked" | "changed" | "gone";
/** `final`: the edit can't be undone (it cleared a bounce, brought an unsubscribe, unlinked a sign-in or moved a join waiting on PayPal). */
export type UpdatePersonResult = ActionState<{ code?: UpdatePersonCode; unchanged?: boolean; final?: boolean }>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NAME_MAX = 100;

/** Edit person. `was` is what the form opened with: if the stored name or email has changed since, nothing is saved ("changed"). */
export async function updatePerson(personId: string, next: PersonFields, was: PersonFields): Promise<UpdatePersonResult> {
  await requireAdmin();
  const refuse = (code: UpdatePersonCode): UpdatePersonResult => ({ status: "error", data: { code } });
  const text = (v: unknown) => (typeof v === "string" ? v.trim() : null);
  const fields = [next?.firstName, next?.lastName, next?.email, was?.firstName, was?.lastName, was?.email].map(text);
  if (typeof personId !== "string" || !UUID.test(personId) || fields.some((f) => f === null)) return refuse("failed");
  const [firstName, lastName, email, wasFirstName, wasLastName, wasEmail] = fields as string[];
  /* Only what changed is checked, here and in update_person: someone with no first name can still have their email fixed. */
  const nameChanged = firstName !== wasFirstName || lastName !== wasLastName;
  if (nameChanged && !firstName) return refuse("first_name");
  if (nameChanged && ([...firstName].length > NAME_MAX || [...lastName].length > NAME_MAX)) return refuse("failed");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("update_person", {
    p_person_id: personId,
    p_first_name: firstName,
    p_last_name: lastName,
    p_email: email,
    p_was_first_name: wasFirstName,
    p_was_last_name: wasLastName,
    p_was_email: wasEmail,
  });
  if (error) {
    console.error("update_person failed:", error.message);
    return refuse(error.code === "42501" ? "session" : "failed");
  }
  if (data === "unchanged") return { status: "success", data: { unchanged: true } };
  if (data === "updated" || data === "updated_final") {
    refresh(personId);
    revalidatePath("/admin/payments");
    return { status: "success", data: { final: data === "updated_final" } };
  }
  if (data === "invalid_email") return refuse("email");
  if (data === "email_taken") return refuse("email_taken");
  if (data === "admin_email_locked") return refuse("admin_email_locked");
  if (data === "changed") return refuse("changed");
  /* A join of theirs is completing in PayPal at this moment: nothing was saved, and saving again in a moment works. */
  if (data === "busy") return refuse("failed");
  if (data === "not_found") return refuse("gone");
  return refuse(data === "invalid_name" ? "first_name" : "failed");
}

/** Undo of the admin's own latest Edit person save. `shown` is what the screen shows now: if anything has changed since, nothing is undone. */
export async function undoPersonUpdate(personId: string, shown: PersonFields): Promise<ActionState> {
  await requireAdmin();
  const fields = [shown?.firstName, shown?.lastName, shown?.email];
  if (typeof personId !== "string" || !UUID.test(personId) || fields.some((f) => typeof f !== "string")) return { status: "error" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("undo_person_update", {
    p_person_id: personId,
    p_first_name: shown.firstName,
    p_last_name: shown.lastName,
    p_email: shown.email,
  });
  if (error) return failed("undo_person_update", error);
  refresh(personId);
  revalidatePath("/admin/payments");
  return data === "undone" ? { status: "success" } : { status: "error" };
}

/** Colour is one of the kit's tag colours (`stone` is the grey). */
export async function setTagColor(tagId: string, color: string): Promise<ActionState> {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("set_tag_color", { p_tag_id: tagId, p_color: color });
  if (error) return failed("set_tag_color", error);
  if (data !== "updated") return { status: "error", message: "Something went wrong. Try again." };
  refresh();
  return { status: "success" };
}

/**
 * Most people one bulk unsubscribe or delete call takes, so a call finishes well inside the request timeout. The
 * screen sends a bigger selection in batches of this size, one after another.
 */
const MAX_BULK = 200;

/** unsubscribe_member for each person (already unsubscribed is a no-op). Returns how many calls failed. */
export async function unsubscribeMembers(personIds: string[]): Promise<ActionState<{ failed: number }>> {
  await requireAdmin();
  if (personIds.length > MAX_BULK) return { status: "error", message: "Something went wrong. Try again." };
  const supabase = await createClient();
  let failedCount = 0;
  for (const ids of chunks(personIds, 20)) {
    const results = await Promise.all(ids.map((id) => supabase.rpc("unsubscribe_member", { p_person_id: id })));
    for (const r of results) if (r.error) failedCount++;
  }
  refresh();
  if (failedCount) {
    console.error(`unsubscribe_member failed for ${failedCount} of ${personIds.length}`);
    return { status: "error", data: { failed: failedCount } };
  }
  return { status: "success", data: { failed: 0 } };
}

/**
 * Cancel membership from People: PayPal stops charging anyone who pays that way (cancelMemberSubscription, which
 * also ends their membership), then cancel_memberships ends the rest. Returns the ids it couldn't cancel.
 */
export async function cancelMemberships(personIds: string[]): Promise<ActionState<{ failed: string[] }>> {
  await requireAdmin();
  if (personIds.length > MAX_BULK) return { status: "error", message: "Something went wrong. Try again.", data: { failed: personIds } };
  const supabase = await createClient();
  const { data: paying, error } = await supabase
    .from("subscriptions")
    .select("person_id")
    .in("person_id", personIds)
    .in("status", LIVE_STATUSES);
  if (error) return failed("cancelMemberships subscriptions", error);

  const failedIds: string[] = [];
  for (const ids of chunks(paying.flatMap((s) => s.person_id ?? []), 5)) {
    const results = await Promise.all(ids.map((id) => cancelMemberSubscription(id)));
    results.forEach((r, i) => r.status === "error" && failedIds.push(ids[i]));
  }
  const rest = personIds.filter((id) => !failedIds.includes(id));
  const ended = await supabase.rpc("cancel_memberships", { p_person_ids: rest });
  refresh();
  // Whoever was cancelled, through PayPal above or here, is told.
  const origin = appOrigin(await requestOrigin());
  after(() => sendCancellationEmails(origin));
  if (ended.error) {
    console.error("cancel_memberships failed:", ended.error.message);
    return { status: "error", data: { failed: personIds } };
  }
  return failedIds.length ? { status: "error", data: { failed: failedIds } } : { status: "success", data: { failed: [] } };
}

/**
 * Delete from People: anyone paying through PayPal has their payments stopped first (cancelMemberSubscription), then
 * delete_people deletes everyone whose payments stopped or who never paid: their tags, notes, activity and membership
 * go, and their payments stay in Payments, from a deleted person. delete_people skips admins, the signed-in admin
 * and anyone PayPal is still charging.
 * Returns the ids that were deleted, and which of the rest are admins.
 */
export async function deletePeople(personIds: string[]): Promise<ActionState<{ removed: string[]; admins: string[] }>> {
  await requireAdmin();
  if (personIds.length > MAX_BULK) return { status: "error", message: "Something went wrong. Try again.", data: { removed: [], admins: [] } };
  const supabase = await createClient();
  // Admins are never deleted, so their payments are left alone too.
  const { data: adminRows, error: adminsError } = await supabase.from("admins").select("person_id").in("person_id", personIds);
  if (adminsError) return failed("deletePeople admins", adminsError);
  const admins = adminRows.map((a) => a.person_id);
  const targets = personIds.filter((id) => !admins.includes(id));
  const { data: paying, error } = await supabase
    .from("subscriptions")
    .select("person_id")
    .in("person_id", targets)
    .in("status", LIVE_STATUSES);
  if (error) return failed("deletePeople subscriptions", error);

  const stillPaying = new Set<string>();
  for (const ids of chunks([...new Set(paying.flatMap((s) => s.person_id ?? []))], 5)) {
    const results = await Promise.all(ids.map((id) => cancelMemberSubscription(id)));
    results.forEach((r, i) => r.status === "error" && stillPaying.add(ids[i]));
  }

  const removed: string[] = [];
  for (const ids of chunks(targets.filter((id) => !stillPaying.has(id)), 200)) {
    const { data: count, error: deleteError } = await supabase.rpc("delete_people", { p_person_ids: ids });
    if (deleteError) {
      console.error("delete_people failed:", deleteError.message);
      continue;
    }
    if (count === ids.length) {
      removed.push(...ids);
      continue;
    }
    // Some were skipped (someone PayPal is still charging, or made an admin a moment ago): read back which ones are deleted.
    const { data: gone, error: readError } = await supabase.from("people").select("id").in("id", ids).not("deleted_at", "is", null);
    if (readError) console.error("deletePeople read back failed:", readError.message);
    else removed.push(...gone.map((p) => p.id));
  }
  refresh();
  revalidatePath("/admin/payments");
  if (removed.length === personIds.length) return { status: "success", data: { removed, admins: [] } };
  return { status: "error", data: { removed, admins } };
}

export type ImportRow = { email: string; firstName: string; lastName: string; tags: string[] };

/**
 * The spreadsheet import: add_members (joined today, no join emails), then each tag named in the file, created when
 * new (create_tag matches names case-insensitively) and added with tag_members, to new people and to the people
 * already here whose tags the import adds to.
 *
 * Once add_members has run, the people are added whatever happens to the tags: a tag that fails doesn't stop the
 * others, and the action still refreshes the list and returns success with `tagsFailed`, so the screen keeps the added
 * people and says some tags weren't added. With nobody new, only the tags are added.
 */
export async function importPeople(
  rows: ImportRow[],
  tagUpdates: { email: string; tags: string[] }[],
): Promise<ActionState<{ added: number; tagsFailed?: boolean }>> {
  await requireAdmin();
  if (rows.length + tagUpdates.length > 2000) return { status: "error", message: "Something went wrong. Try again." };
  const supabase = await createClient();
  let added = 0;
  if (rows.length) {
    const { data, error } = await supabase.rpc("add_members", {
      p_members: rows.map((r) => ({
        email: r.email,
        full_name: [r.firstName.trim(), r.lastName.trim()].filter(Boolean).join(" "),
        first_name: r.firstName.trim(),
        last_name: r.lastName.trim(),
      })),
      p_join_emails: false,
    });
    if (error) return failed("add_members", error);
    added = data.filter((r) => r.result === "added").length;
  }

  const tagsOk = await tagImported(supabase, [...rows, ...tagUpdates]);
  refresh();
  if (!tagsOk) return { status: "success", data: { added, tagsFailed: true } };
  return { status: "success", data: { added } };
}
