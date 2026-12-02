import type { NextRequest } from "next/server";
import { deliveryFiles } from "@/features/automatic-emails/deliveryFiles";
import { runDailyEmails } from "@/features/automatic-emails/run";
import { canSend, createSender } from "@/features/automatic-emails/sender";
import { renderDigest, type Digest } from "@/features/notifications/digest";
import { sendCancellationEmails } from "@/features/cancel-membership/email";
import { sendReferralInvites } from "@/features/referrals/invites";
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
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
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
  const sender = createSender();
  const run = await runDailyEmails({
    supabase,
    sender,
    origin: request.nextUrl.origin,
    forced,
    budgetMs: TIME_BUDGET_MS,
    loadFiles: deliveryFiles,
  });
  // Stopped before sending began: as before, nothing else is sent either.
  if (run.error && !run.begun) return Response.json({ error: run.error }, { status: 500 });
  const { ready, sent, failed, held, left } = run;

  const alerts = await sendAlertEmails(supabase, sender, request.nextUrl.origin);
  // Referral invites that couldn't be sent when their member asked for them, if there's time left.
  const invites = Date.now() < run.deadline ? await sendReferralInvites(request.nextUrl.origin, supabase, sender) : null;

  // Cancellation emails that couldn't be sent when the membership ended, on the same terms.
  const remaining = run.deadline - Date.now();
  const cancellations = await sendCancellationEmails(request.nextUrl.origin, supabase, sender, remaining);

  const body = { ready, sent, failed, held, left, alerts, invites, cancellations };
  return run.error ? Response.json({ error: run.error, ...body }, { status: 500 }) : Response.json(body);
}

/**
 * Email alerts: each admin on any alert in Settings gets one email listing what's new for theirs since
 * their last one (after the Outbox notifications above, so those are current). Nothing new, no email.
 * Recorded per admin once sent, so a second run sends nothing twice; a failed one is tried again tomorrow
 * with anything newer added. Never fails the run: member emails have already gone.
 */
async function sendAlertEmails(
  supabase: NonNullable<ReturnType<typeof createSecretClient>>,
  sender: ReturnType<typeof createSender>,
  origin: string,
) {
  const digests = await supabase.rpc("admin_alert_digests");
  if (digests.error) {
    console.error("[admin-alerts] admin_alert_digests failed:", digests.error.message);
    return { sent: 0, failed: 0 };
  }
  let sent = 0;
  let failed = 0;
  for (const digest of digests.data as unknown as Digest[]) {
    const email = renderDigest(digest, origin);
    if (email) {
      const result = await sender.send(email);
      if (!result.ok) {
        console.error("[admin-alerts] couldn't send to", digest.person_id, result.error);
        failed++;
        continue;
      }
      sent++;
    }
    // Nothing showable is recorded too, so the same malformed rows aren't looked at every day.
    const recorded = await supabase.rpc("record_admin_alert_sent", { p_person_id: digest.person_id, p_through: digest.through });
    if (recorded.error) console.error("[admin-alerts] record_admin_alert_sent failed:", digest.person_id, recorded.error.message);
  }
  return { sent, failed };
}

function torontoHour() {
  return Number(
    new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", hour: "numeric", hourCycle: "h23" }).format(
      new Date(),
    ),
  );
}
