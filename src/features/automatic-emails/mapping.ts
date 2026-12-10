import type { JSONContent } from "@tiptap/react";
import type { Json } from "@/lib/supabase/database.types";
import { DELAY_MAX, EVERYONE, type Audience, type AutomaticEmail, type CondKind, type Trigger, type Unit } from "./model";

/** An automatic_emails row, as the pages select it. */
export interface AutomaticEmailRow {
  id: string;
  name: string;
  description: string;
  state: string;
  trigger: string;
  trigger_tag_id: string | null;
  delay_amount: number;
  delay_unit: string;
  send_on: string | null;
  conditions: Json;
  mode: string;
  send_to_unsubscribed: boolean;
  subject: string;
  subject_doc: Json;
  body: Json;
  published_at: string | null;
  automatic_email_attachments?: { id: string; name: string; size: number; created_at: string }[];
}

export const AUTOMATIC_EMAIL_COLUMNS =
  "id, name, description, state, trigger, trigger_tag_id, delay_amount, delay_unit, send_on, conditions, mode, send_to_unsubscribed, subject, subject_doc, body, published_at, automatic_email_attachments(id, name, size, created_at)";

type Counts = Pick<AutomaticEmail, "edited" | "approved" | "waiting">;
const NO_COUNTS: Counts = { edited: 0, approved: 0, waiting: 0 };

const KINDS: CondKind[] = ["only", "require", "never", "joined", "tier", "notTier"];
const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const isDoc = (v: Json): v is JSONContent & Json =>
  typeof v === "object" && v !== null && !Array.isArray(v) && (v as { type?: unknown }).type === "doc";

function audienceFrom(conditions: Json): Audience {
  const c = (typeof conditions === "object" && conditions && !Array.isArray(conditions) ? conditions : {}) as Record<string, unknown>;
  const joined = (c.joined ?? {}) as Record<string, unknown>;
  const op = joined.op === "before" || joined.op === "after" || joined.op === "between" ? joined.op : "any";
  return {
    rows: ids(c.rows)
      .map((k) => (k === "not_tier" ? "notTier" : k))
      .filter((k): k is CondKind => (KINDS as string[]).includes(k)),
    only: ids(c.only),
    require: ids(c.require),
    never: ids(c.never),
    joined: { op, from: typeof joined.from === "string" ? joined.from : "", to: typeof joined.to === "string" ? joined.to : "" },
    tiers: ids(c.tiers),
    notTiers: ids(c.not_tiers),
  };
}

export function emailFromRow(row: AutomaticEmailRow, counts: Counts = NO_COUNTS): AutomaticEmail {
  const unit = (["days", "weeks", "months", "years"] as const).find((u) => u === row.delay_unit) ?? "days";
  const same = row.delay_amount === 0;
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    trigger: row.trigger as Trigger,
    tag: row.trigger_tag_id,
    delay: same ? "same" : "days",
    days: same ? "30" : String(row.delay_amount),
    unit,
    sendOn: row.send_on ?? "",
    daysEdited: !same,
    audience: row.conditions ? audienceFrom(row.conditions) : EVERYONE,
    mode: row.mode === "review" ? "review" : "auto",
    sendToUnsubscribed: row.send_to_unsubscribed,
    state: row.state === "published" || row.state === "trash" ? row.state : "draft",
    subject: row.subject,
    subjectDoc: isDoc(row.subject_doc) ? row.subject_doc : undefined,
    body: isDoc(row.body) ? row.body : undefined,
    attachments: [...(row.automatic_email_attachments ?? [])]
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((a) => ({ id: a.id, name: a.name, size: a.size })),
    wasPublished: row.published_at !== null,
    ...counts,
  };
}

/**
 * The whole draft as save_automatic_email's patch. Dates left blank are left out, as the database expects.
 * A delay that isn't a whole number from 1 to the unit's maximum (DELAY_MAX) is left out too, never clamped or
 * rounded: the database would refuse it and fail the whole save. The editor shows "Not saved" while it's left out
 * (delayRefused) and blocks publishing until it's shortened (checkEmail).
 */
export function patchFromEmail(e: AutomaticEmail): Record<string, Json> {
  const days = String(e.days).trim();
  const n = /^\d+$/.test(days) ? Number(days) : NaN;
  const amount = e.delay === "same" ? 0 : Number.isInteger(n) && n >= 1 && n <= DELAY_MAX[e.unit] ? n : null;
  const { op, from, to } = e.audience.joined;
  return {
    name: e.name,
    description: e.description ?? "",
    trigger: e.trigger,
    trigger_tag_id: e.trigger === "tag_added" ? e.tag : null,
    ...(amount !== null && { delay_amount: amount, delay_unit: e.unit satisfies Unit }),
    send_on: e.sendOn || null,
    conditions: {
      version: 2,
      rows: e.audience.rows.map((k) => (k === "notTier" ? "not_tier" : k)),
      only: e.audience.only,
      require: e.audience.require,
      never: e.audience.never,
      joined: { op, ...(from && { from }), ...(to && { to }) },
      tiers: e.audience.tiers ?? [],
      not_tiers: e.audience.notTiers ?? [],
    },
    mode: e.mode,
    send_to_unsubscribed: e.sendToUnsubscribed ?? false,
    subject: e.subject,
    subject_doc: (e.subjectDoc ?? {}) as Json,
    body: (e.body ?? {}) as Json,
  };
}
