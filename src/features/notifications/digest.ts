import { EMAIL_COLORS } from "@/features/automatic-emails/render";
import type { OutgoingEmail } from "@/features/automatic-emails/sender";
import { ALERTS } from "./alerts";
import { describe, type NotificationCopy } from "./copy";
import { parseNotification, type NotificationRow } from "./parse";

/** One admin's alert email, as admin_alert_digests() returns it. */
export interface Digest {
  person_id: string;
  email: string;
  first_name: string | null;
  notifications: NotificationRow[];
  through: string;
}

const AREAS: NotificationCopy["area"][] = ["Outbox", "Payments", "People"];

/**
 * The daily alert email for one admin: what's new for the alerts they're on, grouped like the panel, each
 * line in the panel's words (copy.ts) and linked to the page where the next step happens. Null when nothing
 * in it can be shown (every row's data was malformed), so nothing is sent.
 */
export function renderDigest(digest: Digest, origin: string): OutgoingEmail | null {
  const items = digest.notifications.flatMap((row) => {
    const n = parseNotification(row);
    return n ? [{ type: n.type, copy: describe(n) }] : [];
  });
  if (!items.length) return null;

  const url = (href: string) => new URL(href, origin).toString();
  const settings = url("/admin/settings#alerts");
  const subject = `${items.length} new ${items.length === 1 ? "update" : "updates"} in the SDC admin portal`;
  const greeting = digest.first_name?.trim() ? `Hi ${digest.first_name.trim()},` : "Hi,";
  const intro = "Here’s what’s new since your last alert email.";
  // Which alerts brought this, so they know where it comes from and what to change.
  const alertNames = ALERTS.filter((a) => items.some((i) => i.type === a.key)).map((a) => a.label);
  const why = `You get this email because you’re on these alerts in Settings: ${alertNames.join(", ")}.`;
  const groups = AREAS.map((area) => ({ area, copies: items.filter((i) => i.copy.area === area).map((i) => i.copy) })).filter(
    (g) => g.copies.length,
  );

  const text =
    `${greeting}\n\n${intro}\n\n` +
    groups
      .map((g) => `${g.area}\n` + g.copies.map((c) => `- ${c.title}${c.body ? `\n  ${c.body}` : ""}\n  ${url(c.href)}`).join("\n"))
      .join("\n\n") +
    `\n\n--\n${why}\nChange them: ${settings}\n`;

  const link = `color:${EMAIL_COLORS.link}`;
  const html =
    `<div style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:${EMAIL_COLORS.text};max-width:600px">` +
    `<p style="margin:0 0 12px">${escape(greeting)}</p>` +
    `<p style="margin:0 0 20px">${escape(intro)}</p>` +
    groups
      .map(
        (g) =>
          `<h2 style="font-size:16px;line-height:1.3;margin:0 0 8px">${g.area}</h2>` +
          `<ul style="margin:0 0 20px;padding-left:24px">` +
          g.copies
            .map(
              (c) =>
                `<li style="margin:0 0 6px"><a href="${escape(url(c.href))}" style="${link}">${escape(c.title)}</a>` +
                (c.body ? `<br><span style="color:${EMAIL_COLORS.muted}">${escape(c.body)}</span>` : "") +
                `</li>`,
            )
            .join("") +
          `</ul>`,
      )
      .join("") +
    `<hr style="border:0;border-top:1px solid ${EMAIL_COLORS.rule};margin:24px 0 12px">` +
    `<p style="margin:0;font-size:14px;color:${EMAIL_COLORS.muted}">${escape(why)} ` +
    `<a href="${escape(settings)}" style="${link}">Change them in Settings</a>.</p>` +
    `</div>`;

  return { to: digest.email, subject, text, html };
}

function escape(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
