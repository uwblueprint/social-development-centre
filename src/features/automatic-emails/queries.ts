import "server-only";
import { createClient } from "@/lib/supabase/server";
import { AUTOMATIC_EMAIL_COLUMNS, emailFromRow, type AutomaticEmailRow } from "./mapping";
import { pretty, type AutomaticEmail, type Recipient, type TagOption, type TierOption } from "./model";

/** Every automatic email, oldest first, as the list shows them. */
export async function listAutomaticEmails(): Promise<AutomaticEmail[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("automatic_emails")
    .select(AUTOMATIC_EMAIL_COLUMNS)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data as AutomaticEmailRow[]).map((row) => emailFromRow(row));
}

/** Every tag, A to Z, for the pickers. */
export async function listTagOptions(): Promise<TagOption[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("tags").select("id, name, color").order("name");
  if (error) throw error;
  return data;
}

/** Every tier in the order admins set, archived ones included, for the pickers and to name the tiers emails use. */
export async function listTierOptions(): Promise<TierOption[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("tiers").select("id, name, archived_at").order("position");
  if (error) throw error;
  return data.map((t) => ({ id: t.id, name: t.name, archived: t.archived_at !== null }));
}

/** Saved backup text by field id. Fields without a row use the editor's defaults. */
export async function getFallbacks(): Promise<Record<string, string>> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("email_fallbacks").select("field, value");
  if (error) throw error;
  return Object.fromEntries(data.map((f) => [f.field, f.value]));
}

/** Far enough ahead to cover the longest delay (5 years), so every send the Outbox has queued counts. */
const ALL_UPCOMING_DAYS = 5 * 366 + 31;
/** People per `.in(...)` request, so a long list never builds an oversized URL. */
const CHUNK = 200;
/** Rows per outbox_upcoming request: PostgREST's default max-rows cap. */
const PAGE = 1000;

export interface EmailOutbox {
  /** Every send the Outbox has queued for this email, soonest first. Empty unless it's published. */
  recipients: Recipient[];
  /** Sends that were edited, approved or are waiting for review: the unpublish warning. */
  counts: { edited: number; approved: number; waiting: number };
}

/**
 * What one email's page needs from the Outbox: who it's queued for (the "N members will get this" line and
 * the preview) and how many sends were edited, approved or are waiting for review (the unpublish warning).
 * Reads every queued send, not only the next 30 days (outbox_upcoming's default), so the count is the real one.
 */
export async function getEmailOutbox(id: string): Promise<EmailOutbox> {
  const supabase = await createClient();
  // PostgREST returns at most PAGE rows per request, so read page by page until a short page.
  // A stable order keeps rows from shifting between pages.
  const mine = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .rpc("outbox_upcoming", { p_days: ALL_UPCOMING_DAYS })
      .select("occurrence_id, person_id, first_name, last_name, full_name, email, due_on, status, edited")
      .eq("automatic_email_id", id)
      .order("due_on")
      .order("occurrence_id")
      .order("person_id")
      .range(from, from + PAGE - 1);
    if (error) throw error;
    mine.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }
  const counts = {
    edited: mine.filter((s) => s.edited).length,
    approved: mine.filter((s) => s.status === "approved").length,
    waiting: mine.filter((s) => s.status === "waiting_review" || s.status === "past_due").length,
  };

  const joined = new Map<string, string>();
  const ids = [...new Set(mine.map((s) => s.person_id))];
  for (let i = 0; i < ids.length; i += CHUNK) {
    const { data: rows, error: joinedError } = await supabase
      .from("memberships")
      .select("person_id, joined_at")
      .in("person_id", ids.slice(i, i + CHUNK));
    if (joinedError) throw joinedError;
    for (const r of rows) joined.set(r.person_id, r.joined_at);
  }

  const recipients = mine.map((s): Recipient => {
    const fields: Record<string, string> = { email: s.email };
    if (s.first_name) fields.first_name = s.first_name;
    if (s.last_name) fields.last_name = s.last_name;
    if (s.full_name) fields.full_name = s.full_name;
    const at = joined.get(s.person_id);
    if (at) {
      fields.join_date = new Date(at).toLocaleDateString("en-CA", {
        month: "long",
        day: "numeric",
        year: "numeric",
        timeZone: "America/Toronto",
      });
    }
    return {
      personId: s.person_id,
      name: s.full_name || s.email,
      email: s.email,
      sendDate: pretty(new Date(`${s.due_on}T12:00:00`)),
      dueOn: s.due_on,
      fields,
    };
  });

  return { recipients, counts };
}
