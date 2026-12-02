import "server-only";
import { EMAIL_COLORS } from "@/features/automatic-emails/render";
import { savedReplyTo } from "@/features/automatic-emails/replyTo";
import { canSend, createSender, type OutgoingEmail, type Sender } from "@/features/automatic-emails/sender";
import { defaultFooterDoc, footerHtml, footerText, type FooterDoc } from "@/features/email-footer/doc";
import { nonMemberFooter } from "@/features/email-footer/nonMember";
import { createSecretClient } from "@/lib/supabase/secret";

type Db = NonNullable<ReturnType<typeof createSecretClient>>;

export type CancellationEmail = {
  cancellation_id: string;
  to_email: string;
  first_name: string;
  unsubscribe_token: string;
  unsubscribed: boolean;
};

/** The words in docs/backend/system-emails.md, section 4. */
const words = (firstName: string) => ({
  subject: "Your SDC membership is cancelled",
  heading: "Your membership is cancelled",
  cancelled: `${firstName ? `Hi ${firstName}, we've` : "We've"} cancelled your membership. You won't be charged again.`,
  emails: "You'll keep getting SDC emails unless you unsubscribe.",
  rejoin: "Rejoin SDC",
});

/** Claimed a few at a time, so one that fails is back in line soon; a call keeps claiming until none are left or its time is up. */
const BATCH = 5;
const TIME_BUDGET_MS = 40_000;
/** A batch isn't started with less than this left: five sends shouldn't run past the request's limit. */
const BATCH_NEEDS_MS = 10_000;

/**
 * Sends "Your membership is cancelled" for cancellations that haven't had it: right after a cancel (the
 * cancel link, an admin, PayPal's webhook) and again in the daily run for any that failed. Each is claimed
 * in the database first, so two runs don't send the same one, and recorded only once it has gone: a failed
 * or interrupted one is claimed again later, for three days.
 */
export async function sendCancellationEmails(
  origin: string,
  db: Db | null = createSecretClient(),
  sender?: Sender,
  budgetMs = TIME_BUDGET_MS,
) {
  const result = { sent: 0, failed: 0 };
  if (!db || !canSend()) return result;
  const deadline = Date.now() + budgetMs;
  let footer: FooterDoc | undefined;

  while (deadline - Date.now() >= BATCH_NEEDS_MS) {
    const claimed = await db.rpc("claim_cancellation_emails", { p_limit: BATCH });
    if (claimed.error) {
      console.error("[cancellation-email] claim_cancellation_emails failed:", claimed.error.message);
      return result;
    }
    if (!claimed.data.length) return result;

    if (!footer) {
      // Without the saved footer the email would go out with the default one: leave them claimed, to go later.
      const saved = await db.from("email_footer").select("doc").maybeSingle();
      if (saved.error) {
        console.error("[cancellation-email] email_footer failed:", saved.error.message);
        return result;
      }
      footer = (saved.data?.doc as unknown as FooterDoc | undefined) ?? defaultFooterDoc();
    }
    sender ??= createSender(await savedReplyTo(db));

    for (const email of claimed.data) {
      let error: string | null;
      try {
        const sent = await sender.send(renderCancellationEmail(email, origin, footer));
        error = sent.ok ? null : sent.error;
      } catch (thrown) {
        error = thrown instanceof Error ? thrown.message : String(thrown);
      }
      if (error !== null) {
        result.failed++;
        console.error("[cancellation-email] couldn't send", email.cancellation_id, error);
        continue;
      }
      result.sent++;
      const marked = await db.rpc("mark_cancellation_email_sent", { p_cancellation_id: email.cancellation_id });
      if (marked.error) console.error("[cancellation-email] mark_cancellation_email_sent failed:", email.cancellation_id, marked.error.message);
    }
  }
  return result;
}

/** Laid out like every SDC email, with the footer for someone who is no longer a member. */
export function renderCancellationEmail(email: CancellationEmail, origin: string, footer: FooterDoc): OutgoingEmail {
  const w = words(email.first_name.trim());
  const joinUrl = new URL("/join", origin).toString();
  const unsubscribeUrl = new URL(`/unsubscribe/${email.unsubscribe_token}`, origin).toString();
  const urls = { unsubscribe: unsubscribeUrl };
  const footerDoc = nonMemberFooter(footer);
  const p = (inner: string) => `<p style="margin:0 0 12px">${inner}</p>`;
  return {
    to: email.to_email,
    subject: w.subject,
    unsubscribeUrl,
    text: `${[w.heading, w.cancelled, ...(email.unsubscribed ? [] : [w.emails]), `${w.rejoin}: ${joinUrl}`].join("\n\n")}\n\n--\n${footerText(footerDoc, urls)}\n`,
    html:
      `<div style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:${EMAIL_COLORS.text};max-width:600px">` +
      `<h1 style="font-size:20px;line-height:1.3;margin:0 0 12px">${escape(w.heading)}</h1>` +
      p(escape(w.cancelled)) +
      (email.unsubscribed ? "" : p(escape(w.emails))) +
      p(`<a href="${escape(joinUrl)}" style="color:${EMAIL_COLORS.link}">${escape(w.rejoin)}</a>`) +
      `<hr style="border:0;border-top:1px solid ${EMAIL_COLORS.rule};margin:24px 0 12px">` +
      footerHtml(footerDoc, urls) +
      `</div>`,
  };
}

function escape(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}
