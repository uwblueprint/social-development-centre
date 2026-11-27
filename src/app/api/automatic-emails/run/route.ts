import type { NextRequest } from "next/server";
import { missingSurveyLink, renderDelivery, type Delivery, type Fallbacks } from "@/features/automatic-emails/render";
import { createSender } from "@/features/automatic-emails/sender";
import type { FooterDoc } from "@/features/email-footer/doc";
import { readReferLinkText } from "@/features/email-footer/queries";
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
  // The Outbox reads this to know whether today's emails have gone out. Not being able to record it
  // shouldn't stop the sending.
  const run = await supabase.rpc("start_email_run", { p_forced: forced });
  if (run.error) console.error("[automatic-emails] start_email_run failed:", run.error.message);

  const prepared = await supabase.rpc("prepare_due_sends");
  if (prepared.error) {
    console.error("[automatic-emails] prepare_due_sends failed:", prepared.error.message);
    return Response.json({ error: "Couldn't prepare sends" }, { status: 500 });
  }

  // Each send with the Community survey link gets its person's invite before the emails are read. If
  // this fails, the sends that need a link wait for the next run (below); the others still go.
  const invited = await supabase.rpc("create_survey_invites");
  if (invited.error) console.error("[automatic-emails] create_survey_invites failed:", invited.error.message);

  const deliveries = await supabase.rpc("email_deliveries");
  if (deliveries.error) {
    console.error("[automatic-emails] email_deliveries failed:", deliveries.error.message);
    return Response.json({ error: "Couldn't load sends" }, { status: 500 });
  }

  const saved = await supabase.from("email_fallbacks").select("field, value");
  if (saved.error) {
    console.error("[automatic-emails] email_fallbacks failed:", saved.error.message);
    return Response.json({ error: "Couldn't load sends" }, { status: 500 });
  }
  const fallbacks: Fallbacks = Object.fromEntries(saved.data.map((f) => [f.field, f.value]));

  // The footer from Settings, read now so every email waiting to send gets the latest one. No row: the default.
  const footerRow = await supabase.from("email_footer").select("doc").maybeSingle();
  if (footerRow.error) {
    console.error("[automatic-emails] email_footer failed:", footerRow.error.message);
    return Response.json({ error: "Couldn't load sends" }, { status: 500 });
  }
  const footer = footerRow.data?.doc as unknown as FooterDoc | undefined;
  // The refer link's words. If they can't be read, the link goes out with its default words rather than holding
  // up the day's emails.
  const refer = await readReferLinkText(supabase);
  if (refer.error) console.error("[automatic-emails] email_settings failed:", refer.error);

  const sender = createSender();
  const started = Date.now();
  let sent = 0;
  let failed = 0;
  let held = 0;
  // One at a time: Gmail throttles bursts, and SDC sends a few hundred a day at most.
  for (const delivery of deliveries.data as unknown as Delivery[]) {
    if (Date.now() - started > TIME_BUDGET_MS) break;
    // Never send the survey email without its link: it stays ready and goes in the next run.
    if (missingSurveyLink(delivery)) {
      console.error("[automatic-emails] held a send with no survey link:", delivery.send_id);
      held++;
      continue;
    }
    const result = await sender.send(renderDelivery(delivery, request.nextUrl.origin, fallbacks, footer, refer.text));
    const recorded = await supabase.rpc("record_send_result", {
      p_send_id: delivery.send_id,
      p_provider_message_id: result.ok ? result.messageId : null,
      p_error: result.ok ? null : result.error,
    });
    if (recorded.error) {
      console.error("[automatic-emails] record_send_result failed:", delivery.send_id, recorded.error.message);
    }
    if (result.ok) sent++;
    else failed++;
  }

  if (run.data != null) {
    const finished = await supabase.rpc("finish_email_run", {
      p_id: run.data,
      p_ready: prepared.data,
      p_sent: sent,
      p_failed: failed,
    });
    if (finished.error) console.error("[automatic-emails] finish_email_run failed:", finished.error.message);
  }

  // Admin notifications for the Outbox (waiting for review, past due, couldn't send), from what this run
  // left behind. A failure here shouldn't fail the run: the emails have gone.
  const notified = await supabase.rpc("refresh_outbox_notifications");
  if (notified.error) console.error("[automatic-emails] refresh_outbox_notifications failed:", notified.error.message);

  return Response.json({ ready: prepared.data, sent, failed, held, left: deliveries.data.length - sent - failed });
}

function torontoHour() {
  return Number(
    new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", hour: "numeric", hourCycle: "h23" }).format(
      new Date(),
    ),
  );
}
