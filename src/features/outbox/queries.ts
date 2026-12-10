import "server-only";
import type { JSONContent } from "@tiptap/react";
import { createClient } from "@/lib/supabase/server";
import { defaultFooterDoc, type FooterDoc } from "@/features/email-footer/doc";
import { getEmailFooter } from "@/features/email-footer/queries";
import { GIFTED_MEMBERSHIP, GIFTED_TIER_ID } from "@/features/tiers/gifted";
import type { DelayUnit, Member, Rule, Send, Template, Trigger } from "@/app/admin/outbox/_data";
import { textToDoc } from "@/app/admin/outbox/_emailDoc";

/** Everything the Outbox page shows, as the design's model (src/app/admin/outbox/_data.ts). */
export interface OutboxInitial {
  /** Today in Waterloo Region, YYYY-MM-DD: every send's `day` counts from it. */
  today: string;
  /**
   * Today's daily run is over, so whatever is still scheduled for today or earlier goes with tomorrow's.
   * True once email_runs has today's finished run, or from 11 am (the run is in the 10 o'clock hour).
   */
  afterSend: boolean;
  members: Member[];
  /** By automatic email id, in name order. */
  templates: Record<string, Template>;
  sends: Send[];
  /** The footer saved in Settings (the default one if it couldn't be read). */
  footer: FooterDoc;
  /**
   * Parts that couldn't load, so the screen shows their error state instead of a partial picture.
   * list: what's due or couldn't send (the list, and the calendar's to-review and not-sent counts).
   * calendar: what went out today (the calendar's "N sent").
   */
  failed: { list: boolean; calendar: boolean };
}

/** PostgREST returns at most this many rows per request (Supabase's max_rows); bigger reads are paged. */
const PAGE = 1000;
/** Ids per `.in(...)` filter, so no request URL carries thousands of them. */
const CHUNK = 200;

const torontoToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto" }).format(new Date());
const torontoHour = () =>
  Number(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", hour: "numeric", hourCycle: "h23" }).format(new Date()));
const dayOf = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto" }).format(new Date(iso));
/** Whole days from `today` to a YYYY-MM-DD date. */
const daysFrom = (today: string, date: string) => Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
/** A time no later than the start of a Waterloo Region day (UTC-4 or UTC-5); rows are re-checked by their own day. */
const dayStartIso = (date: string) => new Date(Date.parse(`${date}T00:00:00Z`) + 4 * 3_600_000).toISOString();

/** A document with content, or null for the '{}' the database stores when there's none. */
const docOrNull = (doc: unknown): JSONContent | null =>
  doc && typeof doc === "object" && "type" in doc ? (doc as JSONContent) : null;

type Result<T> = { data: T[] | null; error: { message: string } | null };

/** Every row of a read that may pass PostgREST's row limit, a page at a time. */
async function allPages<T>(page: (from: number, to: number) => PromiseLike<Result<T>>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return rows;
  }
}

/** A read filtered by a list of ids, in chunks. */
async function inChunks<T>(ids: string[], read: (chunk: string[]) => PromiseLike<Result<T>>): Promise<T[]> {
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += CHUNK) chunks.push(ids.slice(i, i + CHUNK));
  const results = await Promise.all(chunks.map(read));
  return results.flatMap((r) => {
    if (r.error) throw new Error(r.error.message);
    return r.data ?? [];
  });
}

const warn = (what: string, reason: unknown) =>
  console.error(`[outbox] couldn't load ${what}:`, reason instanceof Error ? reason.message : reason);

/**
 * The Outbox: who's due in the next 30 days (outbox_upcoming), what couldn't send in the last 30 (outbox_not_sent),
 * and what went out today (email_sends), with the people and automatic emails they belong to. Each part loads on
 * its own: one failing marks its part failed and never blanks the page.
 */
export async function loadOutbox(): Promise<OutboxInitial> {
  const supabase = await createClient();
  const today = torontoToday();

  const [upcomingR, notSentR, sentR, runR, tagsR, tiersR, emailsR, footerR] = await Promise.allSettled([
    allPages((from, to) => supabase.rpc("outbox_upcoming", { p_days: 30 }).order("occurrence_id").order("person_id").range(from, to)),
    allPages((from, to) => supabase.rpc("outbox_not_sent", { p_days: 30 }).order("send_id").range(from, to)),
    allPages((from, to) =>
      supabase
        .from("email_sends")
        .select("id, occurrence_id, person_id, automatic_email_id, sent_at, people!person_id(full_name, first_name, last_name, email)")
        .eq("status", "sent")
        .gte("sent_at", dayStartIso(today))
        .order("id")
        .range(from, to),
    ),
    supabase.from("email_runs").select("id").eq("run_on", today).not("finished_at", "is", null).limit(1),
    allPages((from, to) => supabase.from("tags").select("id, name").order("id").range(from, to)),
    allPages((from, to) => supabase.from("tiers").select("id, name").order("id").range(from, to)),
    allPages((from, to) =>
      supabase
        .from("automatic_emails")
        .select("id, name, subject, subject_doc, body, trigger, trigger_tag_id, delay_amount, delay_unit, conditions")
        .order("id")
        .range(from, to),
    ),
    getEmailFooter(),
  ]);

  let footer: FooterDoc;
  if (footerR.status === "fulfilled") footer = footerR.value;
  else {
    warn("the footer", footerR.reason);
    footer = defaultFooterDoc();
  }
  const ranToday = runR.status === "fulfilled" && !runR.value.error && (runR.value.data ?? []).length > 0;
  const afterSend = ranToday || torontoHour() >= 11;

  const parts = { upcoming: upcomingR, "not sent": notSentR, "sent today": sentR, tags: tagsR, tiers: tiersR, "automatic emails": emailsR };
  for (const [what, r] of Object.entries(parts)) if (r.status === "rejected") warn(what, r.reason);
  const failed = {
    list: [upcomingR, notSentR, tagsR, tiersR, emailsR].some((r) => r.status === "rejected"),
    calendar: sentR.status === "rejected",
  };
  if (failed.list) return { today, afterSend, members: [], templates: {}, sends: [], footer, failed };

  const upcoming = upcomingR.status === "fulfilled" ? upcomingR.value : [];
  const notSent = notSentR.status === "fulfilled" ? notSentR.value : [];
  const sent = sentR.status === "fulfilled" ? sentR.value.filter((r) => r.sent_at && dayOf(r.sent_at) === today) : [];
  const tagName = new Map((tagsR.status === "fulfilled" ? tagsR.value : []).map((t) => [t.id, t.name]));
  const tierName = new Map([...(tiersR.status === "fulfilled" ? tiersR.value : []).map((t) => [t.id, t.name] as const), [GIFTED_TIER_ID, GIFTED_MEMBERSHIP] as const]);
  const emails = emailsR.status === "fulfilled" ? emailsR.value : [];
  const tierIds = (e: { conditions: unknown }, key: "tiers" | "not_tiers") => {
    const list = ((e.conditions ?? {}) as Record<string, unknown>)[key];
    return Array.isArray(list) ? list.map(String) : [];
  };

  // Join dates, tiers and trigger dates for the member panel. Optional: without them "Member since", their tier and the trigger date are left out.
  const livePeople = [...new Set([...upcoming, ...notSent].map((r) => r.person_id))];
  const liveOccurrences = [...new Set([...upcoming, ...notSent].map((r) => r.occurrence_id))];
  const giftedUsed = emails.some((e) => tierIds(e, "tiers").includes(GIFTED_TIER_ID));
  const [joinedR, eventsR, giftsR] = await Promise.allSettled([
    inChunks(livePeople, (ids) => supabase.from("memberships").select("person_id, joined_at, tier_id").in("person_id", ids)),
    inChunks(liveOccurrences, (ids) => supabase.from("email_occurrences").select("id, event_at").in("id", ids)),
    inChunks(giftedUsed ? livePeople : [], (ids) =>
      supabase.from("payments").select("person_id").eq("kind", "gift").gt("amount_cents", 0).in("person_id", ids),
    ),
  ]);
  if (joinedR.status === "rejected") warn("join dates", joinedR.reason);
  if (eventsR.status === "rejected") warn("trigger dates", eventsR.reason);
  if (giftsR.status === "rejected") warn("gifted memberships", giftsR.reason);
  const joined = new Map((joinedR.status === "fulfilled" ? joinedR.value : []).map((m) => [m.person_id, m.joined_at]));
  const tierOf = new Map((joinedR.status === "fulfilled" ? joinedR.value : []).map((m) => [m.person_id, m.tier_id]));
  const gifted = new Set((giftsR.status === "fulfilled" ? giftsR.value : []).map((g) => g.person_id));
  const eventDay = new Map((eventsR.status === "fulfilled" ? eventsR.value : []).map((o) => [o.id, daysFrom(today, dayOf(o.event_at))]));

  // People: from the Outbox rows themselves (names, email and tags), then anyone who only got an email today.
  const members: Member[] = [];
  const memberIndex = new Map<string, number>();
  const addMember = (p: {
    person_id: string;
    first_name: string | null;
    last_name: string | null;
    full_name: string | null;
    email: string;
    tags: string[];
  }) => {
    if (memberIndex.has(p.person_id)) return;
    const at = joined.get(p.person_id);
    const tier = tierName.get(tierOf.get(p.person_id) ?? "");
    memberIndex.set(p.person_id, members.length);
    members.push({
      id: p.person_id,
      name: p.full_name || p.email,
      // The sender greets someone with no first name as "there" (First name's fallback); the panel says "this member".
      first: p.first_name || "there",
      last: p.last_name ?? "",
      unnamed: !p.first_name,
      email: p.email,
      tags: [...p.tags].sort((a, b) => a.localeCompare(b)),
      since: at ? daysFrom(today, dayOf(at)) : null,
      ...(tier ? { tier } : {}),
      ...(gifted.has(p.person_id) ? { gifted: true } : {}),
    });
  };
  const tagNames = (tags: { id: string; name: string }[] | null) => (tags ?? []).map((t) => t.name);
  for (const r of [...upcoming, ...notSent]) addMember({ ...r, tags: tagNames(r.tags) });
  for (const r of sent) {
    const p = Array.isArray(r.people) ? r.people[0] : r.people;
    if (p) addMember({ person_id: r.person_id, first_name: p.first_name, last_name: p.last_name, full_name: p.full_name, email: p.email, tags: [] });
  }

  const names = (ids: unknown) => (Array.isArray(ids) ? ids.map((id) => tagName.get(String(id))).filter((n): n is string => !!n) : []);
  const templates: Record<string, Template> = {};
  for (const e of [...emails].sort((a, b) => (a.name || "").localeCompare(b.name || ""))) {
    const c = (e.conditions ?? {}) as { only?: unknown; require?: unknown; never?: unknown };
    const trigger: Trigger =
      e.trigger === "tag_added"
        ? { kind: "tag", tag: (e.trigger_tag_id && tagName.get(e.trigger_tag_id)) || "a deleted tag" }
        : e.trigger === "refers"
          ? { kind: "refers" }
          : e.trigger === "referral_joins"
            ? { kind: "referral_joins" }
            : e.trigger === "on_date"
              ? { kind: "date" }
              : e.trigger === "cancelled"
                ? { kind: "cancelled" }
              : { kind: "joins", referral: e.trigger === "join_referral" ? "with" : e.trigger === "join_no_referral" ? "without" : "any" };
    const rule: Rule = {
      trigger,
      delay: e.delay_amount > 0 ? { n: e.delay_amount, unit: e.delay_unit as DelayUnit } : null,
      audience: {
        only: names(c.only),
        require: names(c.require),
        never: names(c.never),
        tiers: tierIds(e, "tiers")
          .filter((id) => !tierIds(e, "not_tiers").includes(id))
          .map((id) => tierName.get(id))
          .filter((n): n is string => !!n),
      },
    };
    templates[e.id] = {
      key: e.id,
      name: e.name || "Untitled automatic email",
      subject: e.subject,
      body: "",
      subjectDoc: docOrNull(e.subject_doc) ?? textToDoc(e.subject),
      bodyDoc: docOrNull(e.body) ?? textToDoc(""),
      rule,
    };
  }
  const templateBody = new Map(emails.map((e) => [e.id, JSON.stringify(e.body ?? null)]));
  const templateSubject = new Map(emails.map((e) => [e.id, e.subject]));

  /*
   * An Outbox edit, read from what the RPCs return: the subject was edited when it differs from the automatic
   * email's, the message when the body does. (subject_doc alone can't tell: it is also '{}' for an automatic email
   * whose subject was never saved from the Email Editor, its column default.) outbox_upcoming's own `edited` flag
   * rules out any edit when false; outbox_not_sent has no such flag. Saves reading every override by id.
   */
  const editOf = (r: { automatic_email_id: string; subject: string; body: unknown; edited?: boolean }) =>
    r.edited === false
      ? { subject: null, body: null }
      : {
          subject: r.subject === templateSubject.get(r.automatic_email_id) ? null : textToDoc(r.subject),
          body: JSON.stringify(r.body ?? null) === templateBody.get(r.automatic_email_id) ? null : docOrNull(r.body),
        };

  const sends: Send[] = [];
  const push = (
    row: { occurrence_id: string; person_id: string; automatic_email_id: string },
    edit: { subject: JSONContent | null; body: JSONContent | null },
    rest: Pick<Send, "day" | "status" | "fail">,
  ) => {
    const member = memberIndex.get(row.person_id);
    if (member === undefined || !templates[row.automatic_email_id]) return;
    sends.push({
      id: `${row.occurrence_id}:${row.person_id}`,
      occurrenceId: row.occurrence_id,
      personId: row.person_id,
      member,
      template: row.automatic_email_id,
      eventDay: eventDay.get(row.occurrence_id) ?? null,
      ...edit,
      ...rest,
    });
  };
  for (const r of upcoming) {
    const due = daysFrom(today, r.due_on);
    if (r.status === "scheduled" || r.status === "approved") {
      // Approved sends go out on their own, like scheduled ones, with the next run: today's if it hasn't happened yet, else tomorrow's.
      push(r, editOf(r), { day: due > 0 ? due : afterSend ? 1 : 0, status: "scheduled" });
    } else {
      // Waiting for review (or past due: it waits, with no expiry) keeps its due day, so past due reads "N days late".
      // Due today after today's run, approving it sends it tomorrow, so it shows tomorrow.
      push(r, editOf(r), { day: due === 0 && afterSend ? 1 : due, status: "review" });
    }
  }
  for (const r of notSent) {
    push(r, editOf(r), { day: daysFrom(today, dayOf(r.failed_at)), status: "couldnt", fail: r.reason === "bounced" ? "bounce" : "platform" });
  }
  for (const r of sent) push(r, { subject: null, body: null }, { day: 0, status: "sent" });

  return { today, afterSend, members, templates, sends, footer, failed };
}
