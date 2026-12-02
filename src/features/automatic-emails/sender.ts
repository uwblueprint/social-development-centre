import nodemailer, { type Transporter } from "nodemailer";
import { REPLY_TO } from "./footer";

export type OutgoingEmail = {
  to: string;
  subject: string;
  text: string;
  html: string;
  /**
   * The unsubscribe page (`/unsubscribe/<token>`). Member emails only. Admin alert emails have none: admins change
   * their alerts in Settings.
   */
  unsubscribeUrl?: string;
  /** The automatic email's files, downloaded from Storage. */
  attachments?: { filename: string; content: Buffer; contentType: string }[];
  /** Who it's from, by name. Admin emails go from "Potluck"; everything else from SDC (the default). */
  fromName?: string;
};

export type SendResult = { ok: true; messageId: string } | { ok: false; error: string };

export type Sender = { send(email: OutgoingEmail): Promise<SendResult> };

const FROM_NAME = "Social Development Centre";
export const ADMIN_FROM_NAME = "Potluck";

/**
 * Picks how mail goes out. SMTP needs SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASSWORD (the
 * sdcentre@uwblueprint.org account, the same one Supabase uses for sign-in emails); without them,
 * everything is logged instead.
 *
 * Outside production, only addresses in EMAIL_TEST_ALLOWLIST (comma-separated) really receive
 * mail. Everyone else is logged, so a preview or local run against the dev database can't email
 * real members.
 */
export function createSender(replyTo: string = REPLY_TO): Sender {
  const smtp = smtpFromEnv(replyTo);
  const log = logSender();
  if (!smtp) return log;
  if (isProduction()) return smtp;

  const allowed = new Set(
    (process.env.EMAIL_TEST_ALLOWLIST ?? "")
      .split(",")
      .map((address) => address.trim().toLowerCase())
      .filter(Boolean),
  );
  return {
    send: (email) => (allowed.has(email.to.toLowerCase()) ? smtp.send(email) : log.send(email)),
  };
}

/** False in production without SMTP settings: logging instead would record every email as sent. */
export function canSend(): boolean {
  return !isProduction() || smtpFromEnv() !== null;
}

function isProduction() {
  return process.env.VERCEL_ENV === "production";
}

function smtpFromEnv(replyTo: string = REPLY_TO): Sender | null {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD } = process.env;
  if (!SMTP_HOST || !SMTP_PORT || !SMTP_USER || !SMTP_PASSWORD) return null;
  const port = Number(SMTP_PORT);
  const transport = nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    // 465 is TLS from the start; 587 upgrades with STARTTLS.
    secure: port === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASSWORD },
  });
  return transportSender(transport, SMTP_USER, replyTo);
}

/** Sends through a nodemailer transport (SMTP in the app) from `fromAddress`, with replies going to `replyTo`. */
export function transportSender(transport: Transporter, fromAddress: string, replyTo: string = REPLY_TO): Sender {
  return {
    async send(email) {
      try {
        const info = await transport.sendMail({
          from: { name: email.fromName ?? FROM_NAME, address: fromAddress },
          replyTo,
          to: email.to,
          subject: email.subject,
          text: email.text,
          html: email.html,
          attachments: email.attachments,
          headers: unsubscribeHeaders(email.unsubscribeUrl),
        });
        return { ok: true, messageId: info.messageId };
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : String(error) };
      }
    },
  };
}

/**
 * Mail apps' own Unsubscribe button (RFC 8058): they POST to the page's one-click route
 * (src/app/unsubscribe/[token]/one-click), which unsubscribes without opening the page.
 */
export function unsubscribeHeaders(unsubscribeUrl: string | undefined): Record<string, string> | undefined {
  if (!unsubscribeUrl) return undefined;
  const oneClick = new URL(unsubscribeUrl);
  oneClick.pathname = `${oneClick.pathname.replace(/\/$/, "")}/one-click`;
  return {
    "List-Unsubscribe": `<${oneClick.toString()}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
}

// Recorded as sent with a "log:" id, so the run finishes the same way it would with real mail.
function logSender(): Sender {
  return {
    async send(email) {
      console.info("[automatic-emails] not sent (log only):", email.to, "·", email.subject);
      return { ok: true, messageId: `log:${crypto.randomUUID()}` };
    },
  };
}
