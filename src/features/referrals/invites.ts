import "server-only";
import { EMAIL_COLORS } from "@/features/automatic-emails/render";
import { canSend, createSender, type OutgoingEmail, type Sender } from "@/features/automatic-emails/sender";
import { defaultFooterDoc, footerHtml, footerText, type FooterDoc } from "@/features/email-footer/doc";
import { createSecretClient } from "@/lib/supabase/secret";
import { friendLinkPath } from "./types";

type Db = NonNullable<ReturnType<typeof createSecretClient>>;

export type Invite = {
  referral_id: string;
  invite_token: string;
  friend_email: string;
  referrer_first_name: string;
  referrer_name: string;
};

/** The invite's words, from the design (src/app/design/referrals/email). The friend's typed name is never used. */
const words = (referrer: string, first: string) => ({
  subject: `${referrer} invited you to join SDC`,
  preheader: `${first} thought you'd be a great fit, and we'd love to meet you`,
  greeting: "Hi there,",
  intro: `${referrer} thought you'd enjoy getting involved with the Social Development Centre, so they asked us to send you an invite!`,
  about:
    "We're neighbours working together on housing, poverty and climate across Waterloo Region, and our members help decide what we take on next.",
  ctaLead: "Sound like you? You can ",
  cta: "join SDC here",
  ctaTail: " for whatever you can afford.",
  signOff: "Hope to see you soon,",
  signature: "The SDC team",
  reason: `You're getting this because ${first} invited you, and it's the only email we'll send unless you join. `,
});

/** A few at a time, so a call finishes inside its request. */
const BATCH = 5;

/**
 * Sends the invites members asked for with "Email them for me": right after the request, and again in the
 * daily run for any that failed. Each is claimed in the database first, so two runs don't send the same one,
 * and recorded as sent only once it has gone: a failed or interrupted one is claimed again later.
 */
export async function sendReferralInvites(
  origin: string,
  db: Db | null = createSecretClient(),
  sender: Sender = createSender(),
) {
  const result = { sent: 0, failed: 0 };
  if (!db || !canSend()) return result;

  const claimed = await db.rpc("claim_referral_invites", { p_limit: BATCH });
  if (claimed.error) {
    console.error("[referral-invites] claim_referral_invites failed:", claimed.error.message);
    return result;
  }
  if (!claimed.data.length) return result;

  const saved = await db.from("email_footer").select("doc").maybeSingle();
  if (saved.error) console.error("[referral-invites] email_footer failed:", saved.error.message);
  const footer = (saved.data?.doc as unknown as FooterDoc | undefined) ?? defaultFooterDoc();

  for (const invite of claimed.data) {
    let error: string | null;
    try {
      const sent = await sender.send(renderInvite(invite, origin, footer));
      error = sent.ok ? null : sent.error;
    } catch (thrown) {
      error = thrown instanceof Error ? thrown.message : String(thrown);
    }
    if (error !== null) {
      result.failed++;
      console.error("[referral-invites] couldn't send", invite.referral_id, error);
      continue;
    }
    result.sent++;
    const marked = await db.rpc("mark_referral_invite_sent", { p_referral_id: invite.referral_id });
    if (marked.error) console.error("[referral-invites] mark_referral_invite_sent failed:", invite.referral_id, marked.error.message);
  }
  return result;
}

/**
 * The Settings footer for someone who isn't a member: every line holding a member link (and the "you're a
 * member" words beside it) goes, then why the friend got this and their own unsubscribe link.
 */
function inviteFooter(footer: FooterDoc, reason: string): FooterDoc {
  const paragraphs = (footer.content ?? []).flatMap((p) => {
    const lines: FooterDoc[][] = [[]];
    for (const node of p.content ?? []) {
      if (node.type === "hardBreak") lines.push([]);
      else lines.at(-1)!.push(node);
    }
    const kept = lines.filter((line) => !line.some((n) => n.type === "footerLink"));
    if (kept.length === lines.length) return [p];
    const content = kept.flatMap((line, i) => (i ? [{ type: "hardBreak" }, ...line] : line));
    return content.length ? [{ ...p, content }] : [];
  });
  return {
    type: "doc",
    content: [
      ...paragraphs,
      { type: "paragraph", content: [{ type: "text", text: reason }, { type: "footerLink", attrs: { kind: "unsubscribe" } }] },
    ],
  };
}

/** The invite, laid out like every SDC email. A referrer with no usable name is "An SDC member". */
export function renderInvite(invite: Invite, origin: string, footer: FooterDoc): OutgoingEmail {
  const first = invite.referrer_first_name || invite.referrer_name || "An SDC member";
  const w = words(invite.referrer_name || first, first);
  const joinUrl = new URL(friendLinkPath(invite.referral_id), origin).toString();
  const unsubscribeUrl = new URL(`/unsubscribe/${invite.invite_token}`, origin).toString();
  const footerDoc = inviteFooter(footer, w.reason);
  const urls = { unsubscribe: unsubscribeUrl };
  const p = (inner: string) => `<p style="margin:0 0 12px">${inner}</p>`;

  return {
    to: invite.friend_email,
    subject: w.subject,
    unsubscribeUrl,
    text:
      [w.greeting, w.intro, w.about, `${w.ctaLead}${w.cta}${w.ctaTail}\n${joinUrl}`, `${w.signOff}\n${w.signature}`].join("\n\n") +
      `\n\n--\n${footerText(footerDoc, urls)}\n`,
    html:
      `<div style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:${EMAIL_COLORS.text};max-width:600px">` +
      `<div style="display:none;max-height:0;overflow:hidden">${escape(w.preheader)}</div>` +
      p(escape(w.greeting)) +
      p(escape(w.intro)) +
      p(escape(w.about)) +
      p(`${escape(w.ctaLead)}<a href="${escape(joinUrl)}" style="color:${EMAIL_COLORS.link}">${escape(w.cta)}</a>${escape(w.ctaTail)}`) +
      p(`${escape(w.signOff)}<br>${escape(w.signature)}`) +
      `<hr style="border:0;border-top:1px solid ${EMAIL_COLORS.rule};margin:24px 0 12px">` +
      footerHtml(footerDoc, urls) +
      `</div>`,
  };
}

function escape(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}
