import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { deliveryFiles } from "@/features/automatic-emails/deliveryFiles";
import { runDailyEmails } from "@/features/automatic-emails/run";
import { savedReplyTo } from "@/features/automatic-emails/replyTo";
import { canSend, createSender } from "@/features/automatic-emails/sender";
import { sendAlertEmails } from "@/features/notifications/sendDigests";
import { sendCancellationEmails } from "@/features/cancel-membership/email";
import { expireMemberships } from "@/features/members/expire";
import { fillMissingFees } from "@/features/payments/fees";
import { isPayPalConfigured, listSubscriptionTransactions } from "@/features/payments/paypal";
import { sendReferralInvites } from "@/features/referrals/invites";
import { appOrigin } from "@/lib/appOrigin";
import { createSecretClient } from "@/lib/supabase/secret";

// Vercel's Hobby limit. Sends left when time runs out stay ready and go in the next run.
export const maxDuration = 60;
const TIME_BUDGET_MS = 50_000;

/**
 * The daily automatic emails run, at 10:30 am in Waterloo Region (PM, 3 Nov 2026). Vercel cron
 * calls it at 14:30 and 15:30 UTC, because 10:30 Toronto is one or the other depending on daylight
 * saving time; the call outside the 10 o'clock hour does nothing. `?force=1` runs it any time.
 * Running twice sends nothing twice: the database only hands out each send once.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !matches(request.headers.get("authorization"), `Bearer ${secret}`)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const forced = request.nextUrl.searchParams.get("force") === "1";
  if (!forced && torontoHour() !== 10) {
    return Response.json({ skipped: "Not 10 am in Toronto" });
  }

  const supabase = createSecretClient();
  if (!supabase) {
    console.error("[automatic-emails] SUPABASE_SECRET_KEY is not set");
    return Response.json({ error: "Not configured" }, { status: 500 });
  }
  if (!canSend()) {
    console.error("[automatic-emails] SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASSWORD are not all set");
    return Response.json({ error: "Not configured" }, { status: 500 });
  }
  const sender = createSender(await savedReplyTo(supabase));
  const origin = appOrigin(request.nextUrl.origin);
  const run = await runDailyEmails({
    supabase,
    sender,
    origin,
    forced,
    budgetMs: TIME_BUDGET_MS,
    loadFiles: deliveryFiles,
  });
  // Stopped before sending began: as before, nothing else is sent either.
  if (run.error && !run.begun) return Response.json({ error: run.error }, { status: 500 });
  const { ready, sent, failed, held, left } = run;

  const alerts = await sendAlertEmails(supabase, sender, origin, run.deadline);
  // Referral invites that couldn't be sent when their member asked for them, if there's time left.
  const invites = Date.now() < run.deadline ? await sendReferralInvites(origin, supabase, sender) : null;

  // Cancellation emails that couldn't be sent when the membership ended, on the same terms.
  const remaining = run.deadline - Date.now();
  const cancellations = await sendCancellationEmails(origin, supabase, sender, remaining);

  // Memberships more than 30 days past their end date, if there's time left. Never fails the run.
  const expiry = await expireMemberships(supabase, run.deadline);

  // PayPal fees that never arrived, a few a day, last and only with time left. Never fails the run.
  const fees =
    Date.now() < run.deadline && isPayPalConfigured()
      ? await fillMissingFees(supabase, { listTransactions: listSubscriptionTransactions }, run.deadline)
      : null;

  const body = { ready, sent, failed, held, left, alerts, invites, cancellations, expiry, fees };
  return run.error ? Response.json({ error: run.error, ...body }, { status: 500 }) : Response.json(body);
}

function matches(given: string | null, expected: string) {
  const a = Buffer.from(given ?? "");
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function torontoHour() {
  return Number(
    new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", hour: "numeric", hourCycle: "h23" }).format(
      new Date(),
    ),
  );
}
