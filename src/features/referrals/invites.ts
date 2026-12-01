import "server-only";
import { EMAIL_COLORS } from "@/features/automatic-emails/render";
import { canSend, createSender, type OutgoingEmail, type Sender } from "@/features/automatic-emails/sender";
import { countLinks, defaultFooterDoc, footerHtml, footerText, type FooterDoc } from "@/features/email-footer/doc";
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

/**
 * The invite's words, from the design (src/app/design/referrals/email). The friend's typed name is never
 * used. A referrer with no usable name (claim_referral_invites leaves it empty) is "an SDC member".
 */
function words(invite: Invite) {
  const first = invite.referrer_first_name || invite.referrer_name;
  const referrer = invite.referrer_name || first || "An SDC member";
  return {
    subject: `${referrer} invited you to join SDC`,
    preheader: `${first || "An SDC member"} thought you'd be a great fit, and we'd love to meet you`,
    greeting: "Hi there,",
    intro: `${referrer} thought you'd enjoy getting involved with the Social Development Centre, so they asked us to send you an invite!`,
    about:
      "We're neighbours working together on housing, poverty and climate across Waterloo Region, and our members help decide what we take on next.",
    ctaLead: "Sound like you? You can ",
    cta: "join SDC here",
    ctaTail: " for whatever you can afford.",
    signOff: "Hope to see you soon,",
    signature: "The SDC team",
    reason: `You're getting this because ${first || "an SDC member"} invited you, and it's the only email we'll send unless you join.`,
  };
}

/** A few at a time, so a call finishes inside its request. */
const BATCH = 5;

/**
 * Sends the invites members asked for with "Email them for me": right after the request, and again in the
 * daily run for any that failed. Each is claimed in the database first, so two runs don't send the same one,
 * and recorded as sent only once it has gone: a failed or interrupted one is claimed again later, for three days.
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

  // Without the saved footer the invite would go out with the default one: leave them claimed, to go later.
  const saved = await db.from("email_footer").select("doc").maybeSingle();
  if (saved.error) {
    console.error("[referral-invites] email_footer failed:", saved.error.message);
    return result;
  }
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

/** The default footer's line for members (defaultFooterDoc in src/features/email-footer/doc.ts). */
const MEMBER_REASON = /You're getting this because you're an SDC member\.\s*/g;

/**
 * The Settings footer for someone who isn't a member. Everything admins wrote stays (SDC's name and mailing
 * address are in there somewhere), except the default "you're a member" sentence; the refer and cancel links
 * drop out because they get no address. Then why the friend got this. If admins reworded the member sentence,
 * their wording stays.
 */
function inviteFooter(footer: FooterDoc, reason: string): FooterDoc {
  const strip = (node: FooterDoc): FooterDoc =>
    node.text !== undefined
      ? { ...node, text: node.text.replace(MEMBER_REASON, "") }
      : node.content
        ? { ...node, content: node.content.map(strip).filter((n) => n.text !== "") }
        : node;
  // A paragraph that was only that sentence goes with it.
  const kept = (footer.content ?? []).map(strip).filter((p, i) => p.content?.length || !footer.content![i].content?.length);
  const last: FooterDoc[] = [{ type: "text", text: reason }];
  if (!countLinks(footer).unsubscribe) last.push({ type: "text", text: " " }, { type: "footerLink", attrs: { kind: "unsubscribe" } });
  return { type: "doc", content: [...kept, { type: "paragraph", content: last }] };
}

/** The invite, laid out like every SDC email. */
export function renderInvite(invite: Invite, origin: string, footer: FooterDoc): OutgoingEmail {
  const w = words(invite);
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
