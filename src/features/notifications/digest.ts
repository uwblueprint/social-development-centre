import {
  ADMIN_EMAIL_COLORS,
  adminEmailHtml,
  buttonHtml,
  escapeHtml,
  headingHtml,
} from "@/features/automatic-emails/adminEmail";
import { ADMIN_FROM_NAME, type OutgoingEmail } from "@/features/automatic-emails/sender";
import { usableEmail } from "@/lib/email";
import { outboxHref, paymentsHref } from "@/lib/links";
import { TODO_TYPES } from "./alerts";
import { describe, money } from "./copy";
import { parseNotification, type NotificationRow } from "./parse";
import type { AdminNotification, NotificationType, PersonRef } from "./types";

/** A notification as admin_alert_digests() returns it. */
export interface DigestRow extends NotificationRow {
  /** Newer than this admin's last digest. */
  new?: boolean;
  /** Payments stopped only: the person's address and first name, when they're still on file. */
  contact?: { email: string | null; first_name: string | null } | null;
}

/** One admin's digest, as admin_alert_digests() returns it. */
export interface Digest {
  person_id: string;
  email: string;
  first_name: string | null;
  notifications: DigestRow[];
  /** Their last digest covered everything up to here. */
  since: string;
  through: string;
}

interface Todo {
  line1: string;
  line2: string;
  button: string;
  href: string;
}

/** `headline` stands in for the line in a subject. */
interface Bullet {
  line: string;
  headline: string;
}

type Item = { n: AdminNotification; row: DigestRow };
type Of<K extends NotificationType> = Extract<AdminNotification, { type: K }>;

/**
 * The daily notifications digest for one admin, in the words and layout of docs/backend/system-emails.md, section 3:
 * To do (every To do kind still open, however old) and New notifications (everything else new since their last
 * digest, one bullet per kind). Null when nothing new can be shown, so nothing is sent.
 */
export function renderDigest(digest: Digest, origin: string, now = new Date()): OutgoingEmail | null {
  const items = digest.notifications.flatMap((row) => {
    const n = parseNotification(row);
    return n ? [{ n, row }] : [];
  });
  if (!items.some((i) => i.row.new === true)) return null;

  const url = (href: string) => new URL(href, origin).toString();
  const todos = todoRows(items.filter((i) => isTodo(i.n.type)), url);
  const bullets = newBullets(items.filter((i) => i.row.new === true && !isTodo(i.n.type)).map((i) => i.n));
  if (!todos.length && !bullets.length) return null;

  const todoHeading = `To do for ${dayAndDate(now)}`;
  const newHeading = `New notifications since ${dayAndDate(new Date(digest.since))} at ${time(new Date(digest.since))}`;
  const settings = url("/admin/settings#alerts");
  const footer = "Change which notifications you get";

  const text =
    [
      ...(todos.length ? [`${todoHeading}\n\n${todos.map((t) => `${t.line1}\n${t.line2}\n${t.button}: ${t.href}`).join("\n\n")}`] : []),
      ...(bullets.length ? [`${newHeading}\n\n${bullets.map((b) => `- ${b.line}`).join("\n")}`] : []),
    ].join("\n\n") + `\n\n--\n${footer}: ${settings}\n`;

  const C = ADMIN_EMAIL_COLORS;
  const sectionHeading = (words: string) => headingHtml(words, `margin:0;padding:0 0 8px;border-bottom:1px solid ${C.rule}`);
  const todoHtml =
    sectionHeading(todoHeading) +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0">` +
    todos
      .map((t, i) => {
        const line = i < todos.length - 1 ? `border-bottom:1px solid ${C.rule};` : "";
        // Two inline blocks: side by side when there's room, the button under the text when there isn't (and in Outlook).
        return (
          `<tr><td align="right" style="${line}padding:12px 0;text-align:right">` +
          `<div style="display:inline-block;width:100%;max-width:330px;vertical-align:middle;text-align:left">` +
          `<p style="margin:0">${escapeHtml(t.line1)}</p><p style="margin:0">${escapeHtml(t.line2)}</p></div>` +
          `<div style="display:inline-block;width:100%;max-width:178px;vertical-align:middle;text-align:right;padding-top:8px">` +
          `${buttonHtml(t.href, t.button, { primary: false, margin: "0 0 0 auto", align: "right" })}</div></td></tr>`
        );
      })
      .join("") +
    `</table>`;
  const newHtml =
    sectionHeading(newHeading) +
    `<ul style="margin:0;padding:12px 0 0 24px">${bullets.map((b) => `<li style="margin:0 0 8px">${escapeHtml(b.line)}</li>`).join("")}</ul>`;
  const html = adminEmailHtml(
    [...(todos.length ? [todoHtml] : []), ...(bullets.length ? [newHtml] : [])].join(`<div style="height:32px"></div>`) +
      `<p style="margin:32px 0 0;padding:16px 0 0;border-top:1px solid ${C.rule};font-size:14px;line-height:1.5;color:${C.muted}">` +
      `<a href="${escapeHtml(settings)}" style="color:${C.muted};text-decoration:underline">${escapeHtml(footer)}</a></p>`,
  );

  return { to: digest.email, fromName: ADMIN_FROM_NAME, subject: subject(todos.length, bullets), text, html };
}

function subject(todoCount: number, bullets: Bullet[]) {
  const todo = `${todoCount} ${todoCount === 1 ? "thing" : "things"} to do`;
  if (todoCount && bullets.length) return `${todo} · ${bullets[0].headline}`;
  if (todoCount) return todo;
  if (bullets.length === 1) return bullets[0].headline;
  if (bullets.length === 2) return `${bullets[0].headline} · ${bullets[1].headline}`;
  return `${bullets[0].headline} and ${bullets.length - 1} more updates`;
}

const isTodo = (type: NotificationType) => (TODO_TYPES as readonly NotificationType[]).includes(type);

function todoRows(items: Item[], url: (href: string) => string): Todo[] {
  const of = <K extends NotificationType>(type: K) => items.filter((i): i is Item & { n: Of<K> } => i.n.type === type);
  const latest = <K extends NotificationType>(type: K) =>
    of(type).reduce<(Item & { n: Of<K> }) | null>((last, i) => (!last || i.n.occurredAt >= last.n.occurredAt ? i : last), null);
  const outbox = url(outboxHref());
  const couldntSend = url(outboxHref({ tab: "couldnt-send" }));
  const rows: Todo[] = [];

  // One notification per Outbox situation carries the whole count; a day's failures are their own notification.
  const waiting = latest("outboxWaiting")?.n.data.count ?? 0;
  if (waiting === 1) rows.push({ line1: "1 email is waiting for review", line2: "It's due within 2 days.", button: "Review email", href: outbox });
  else if (waiting > 1)
    rows.push({ line1: `${waiting} emails are waiting for review`, line2: "The first is due within 2 days.", button: "Review emails", href: outbox });

  const pastDue = latest("outboxPastDue")?.n.data.count ?? 0;
  if (pastDue === 1)
    rows.push({ line1: "1 email missed its send day", line2: "Once approved, it goes out at 10:30 the next morning.", button: "Review email", href: outbox });
  else if (pastDue > 1)
    rows.push({ line1: `${pastDue} emails missed their send day`, line2: "Once approved, they go out at 10:30 the next morning.", button: "Review emails", href: outbox });

  const failed = of("outboxFailed").reduce((sum, i) => sum + i.n.data.count, 0);
  if (failed === 1)
    rows.push({ line1: "1 email couldn't send", line2: "It failed 3 times, so it won't be tried again.", button: "See email", href: couldntSend });
  else if (failed > 1)
    rows.push({ line1: `${failed} emails couldn't send`, line2: "Each failed 3 times, so they won't be tried again.", button: "See emails", href: couldntSend });

  for (const { n, row } of of("paymentsStopped")) {
    const name = oneLine(n.data.person.name);
    const address = row.contact?.email ? usableEmail(row.contact.email) : null;
    const firstName = oneLine(row.contact?.first_name ?? "");
    rows.push({
      line1: `${name}'s membership payments stopped`,
      line2: "PayPal stopped them after 2 declined cards.",
      ...(address && firstName
        ? { button: `Email ${firstName}`, href: `mailto:${encodeURIComponent(address).replaceAll("%40", "@")}` }
        : { button: "Open payments", href: url(paymentsHref({ q: n.data.person.name })) }),
    });
  }

  for (const { n } of of("paymentUnmatched")) {
    rows.push({
      line1: `A ${money(n.data.amount)} payment isn't linked to anyone`,
      line2: `It came in on ${dayMonth.format(new Date(n.occurredAt))}.`,
      button: "Match payment",
      href: url(paymentsHref({ payment: n.data.paymentId })),
    });
  }
  return rows;
}

function newBullets(items: AdminNotification[]): Bullet[] {
  const of = <K extends NotificationType>(...types: K[]) => items.filter((n): n is Of<K> => (types as NotificationType[]).includes(n.type));
  const name = (p: PersonRef) => oneLine(p.name);
  const bullets: Bullet[] = [];
  const add = (line: string, headline = line) => bullets.push({ line, headline });

  const joins = of("memberJoins", "referralJoins");
  if (joins.length === 1) {
    const [j] = joins;
    add(j.type === "referralJoins" ? `${name(j.data.person)} joined from ${name(j.data.referrer)}'s referral` : `${name(j.data.person)} joined`);
  } else if (joins.length > 1) {
    const head = `${joins.length} people joined`;
    add(`${head}: ${names(joins.map((j) => name(j.data.person)))}`, head);
  }

  const paid = of("paymentReceived");
  if (paid.length === 1) add(`${name(paid[0].data.person)} paid ${money(paid[0].data.amount)}`);
  else if (paid.length > 1) add(`${paid.length} payments came in, ${money(paid.reduce((sum, p) => sum + p.data.amount, 0))} in total`);

  const declined = of("paymentDeclined");
  if (declined.length === 1) {
    const head = `${name(declined[0].data.person)}'s card was declined`;
    add(`${head}. PayPal will try again.`, head);
  } else if (declined.length > 1) {
    const head = `${declined.length} cards were declined`;
    add(`${head}: ${names(declined.map((d) => name(d.data.person)))}. PayPal will try again.`, head);
  }

  const reversed = of("refunds");
  if (reversed.length === 1) {
    const r = reversed[0];
    // A refund isn't in the design: it reads as the panel words it.
    add(r.data.kind === "reversal" ? `${name(r.data.person)}'s ${money(r.data.amount)} payment was reversed through PayPal or their bank` : oneLine(describe(r).title));
  } else if (reversed.length > 1) {
    const head = `${reversed.length} payments were reversed`;
    add(`${head}: ${names(reversed.map((r) => name(r.data.person)))}`, head);
  }

  const unsubscribed = of("unsubscribes");
  if (unsubscribed.length === 1) add(`${name(unsubscribed[0].data.person)} unsubscribed from emails`);
  else if (unsubscribed.length > 1) {
    const head = `${unsubscribed.length} people unsubscribed from emails`;
    add(`${head}: ${names(unsubscribed.map((u) => name(u.data.person)))}`, head);
  }

  const cancelled = of("cancels");
  if (cancelled.length === 1) {
    const head = `${name(cancelled[0].data.person)} cancelled`;
    const reason = oneLine(cancelled[0].data.reason ?? "");
    add(reason ? `${head}. Reason: "${reason}"` : head, head);
  } else if (cancelled.length > 1) {
    const head = `${cancelled.length} people cancelled`;
    add(`${head}: ${names(cancelled.map((c) => name(c.data.person)))}`, head);
  }

  // Nothing writes tier changes yet, and no one can be on their alert (ALERTS), so this is ready for when something does.
  const tiers = of("pausesOrTierChanges").flatMap((t) => (t.data.change === "tier" ? [{ person: t.data.person, tier: t.data.tier }] : []));
  if (tiers.length === 1) add(`${name(tiers[0].person)} moved to the ${oneLine(tiers[0].tier)} tier`);
  else if (tiers.length > 1) {
    const head = `${tiers.length} people changed tier`;
    add(`${head}: ${names(tiers.map((t) => name(t.person)))}`, head);
  }
  return bullets;
}

/** Up to 4 names; past that, two names and a count. */
function names(list: string[]) {
  if (list.length > 4) return `${list[0]}, ${list[1]} and ${list.length - 2} more`;
  return list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}` : (list[0] ?? "");
}

function oneLine(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

const TIME_ZONE = "America/Toronto";
const weekdayDayMonth = new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, weekday: "long", day: "numeric", month: "long" });
const dayMonth = new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, day: "numeric", month: "long" });
const hourMinute = new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, hour: "numeric", minute: "2-digit", hourCycle: "h23" });

/** "Thursday 26 November", Toronto time. */
function dayAndDate(date: Date) {
  const parts = Object.fromEntries(weekdayDayMonth.formatToParts(date).map((p) => [p.type, p.value]));
  return `${parts.weekday} ${parts.day} ${parts.month}`;
}

/** "10:30" or "9:05", Toronto time. */
function time(date: Date) {
  const parts = Object.fromEntries(hourMinute.formatToParts(date).map((p) => [p.type, p.value]));
  return `${Number(parts.hour)}:${parts.minute}`;
}
