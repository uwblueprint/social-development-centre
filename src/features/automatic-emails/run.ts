import { missingSurveyLink, renderDelivery, type Delivery, type Fallbacks } from "./render";
import type { OutgoingEmail, SendResult, Sender } from "./sender";
import { withReferLink, type FooterDoc } from "@/features/email-footer/doc";
import type { createSecretClient } from "@/lib/supabase/secret";

type Client = NonNullable<ReturnType<typeof createSecretClient>>;
type Attachment = NonNullable<OutgoingEmail["attachments"]>[number];
export type Files = { filesFor(sendId: string): Promise<Attachment[]> };

/** Claimed a few at a time, so sends this run doesn't reach are free for another run sooner. */
export const CLAIM_BATCH = 10;
/** Waits before trying record_send_result again. */
export const RECORD_RETRY_MS = [200, 1_000, 3_000];

export type DailyRunDeps = {
  supabase: Client;
  sender: Sender;
  origin: string;
  forced: boolean;
  /** Sending stops this long after the sends start; what's left stays ready for the next run. */
  budgetMs: number;
  /** `downloads` is one cache for the whole run, so a file shared by many sends is downloaded once. */
  loadFiles: (supabase: Client, sendIds: string[], downloads: Map<string, Promise<Buffer>>) => Promise<Files>;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
};

export type DailyRunResult = {
  /** What the run answers with when it couldn't finish; null when it did. */
  error: string | null;
  ready: number | null;
  sent: number;
  failed: number;
  held: number;
  /** Claimed but not sent by this run: held, or not reached in time. */
  left: number;
  /** When sending had to stop; the route's other emails use what's left of it. */
  deadline: number;
  /** Sending got under way: the first sends were claimed with their files. */
  begun: boolean;
};

/**
 * The automatic emails part of the daily run: prepares what's due, then claims and sends it a batch at a time.
 * A claimed send is kept from any other run for 15 minutes (claim_sends), so two runs at once never send the
 * same email. However it ends, the run is recorded and the Outbox notifications are refreshed.
 */
export async function runDailyEmails(deps: DailyRunDeps): Promise<DailyRunResult> {
  const { supabase, forced, budgetMs, now = Date.now } = deps;
  const result: DailyRunResult = { error: null, ready: null, sent: 0, failed: 0, held: 0, left: 0, deadline: now() + budgetMs, begun: false };

  // The Outbox reads this to know whether today's emails have gone out. Not being able to record it
  // shouldn't stop the sending.
  const run = await supabase.rpc("start_email_run", { p_forced: forced });
  if (run.error) console.error("[automatic-emails] start_email_run failed:", run.error.message);

  let stop: Stop | null;
  try {
    stop = await sendDue(deps, result);
  } catch (thrown) {
    stop = { error: "The run stopped unexpectedly", detail: thrown instanceof Error ? thrown.message : String(thrown) };
  }
  if (stop) {
    console.error("[automatic-emails]", stop.detail);
    result.error = stop.error;
  }

  // A run that stopped keeps finished_at empty: the Outbox reads a finished run as today's emails having gone.
  if (run.data != null) {
    await logged(
      stop ? "fail_email_run" : "finish_email_run",
      stop
        ? supabase.rpc("fail_email_run", {
            p_id: run.data,
            p_error: stop.detail,
            p_ready: result.ready ?? undefined,
            p_sent: result.sent,
            p_failed: result.failed,
          })
        : supabase.rpc("finish_email_run", { p_id: run.data, p_ready: result.ready ?? 0, p_sent: result.sent, p_failed: result.failed }),
    );
  }

  // Admin notifications for the Outbox (waiting for review, past due, couldn't send), from what this run
  // left behind, including after a run that stopped. A failure here shouldn't fail the run.
  await logged("refresh_outbox_notifications", supabase.rpc("refresh_outbox_notifications"));

  return result;
}

type Stop = { error: string; detail: string };

async function sendDue(deps: DailyRunDeps, result: DailyRunResult): Promise<Stop | null> {
  const { supabase, sender, origin, budgetMs, loadFiles, now = Date.now, sleep = wait } = deps;

  const prepared = await supabase.rpc("prepare_due_sends");
  if (prepared.error) return { error: "Couldn't prepare sends", detail: `prepare_due_sends failed: ${prepared.error.message}` };
  result.ready = prepared.data;

  // Each send with the Community survey link gets its person's invite before the emails are read. If
  // this fails, the sends that need a link wait for the next run (below); the others still go.
  const invited = await supabase.rpc("create_survey_invites");
  if (invited.error) console.error("[automatic-emails] create_survey_invites failed:", invited.error.message);

  const saved = await supabase.from("email_fallbacks").select("field, value");
  if (saved.error) return { error: "Couldn't load sends", detail: `email_fallbacks failed: ${saved.error.message}` };
  const fallbacks: Fallbacks = Object.fromEntries(saved.data.map((f) => [f.field, f.value]));

  // The footer from Settings, read now so every email waiting to send gets the latest one. No row: the default.
  const footerRow = await supabase.from("email_footer").select("doc").maybeSingle();
  if (footerRow.error) return { error: "Couldn't load sends", detail: `email_footer failed: ${footerRow.error.message}` };
  const savedFooter = footerRow.data?.doc as unknown as FooterDoc | undefined;
  // A footer saved before the refer link existed still sends it.
  const footer = savedFooter ? withReferLink(savedFooter) : undefined;

  const downloads = new Map<string, Promise<Buffer>>();
  result.deadline = now() + budgetMs;
  // One at a time: Gmail throttles bursts, and SDC sends a few hundred a day at most.
  while (now() <= result.deadline) {
    const claimed = await supabase.rpc("claim_sends", { p_limit: CLAIM_BATCH });
    if (claimed.error) return { error: "Couldn't load sends", detail: `claim_sends failed: ${claimed.error.message}` };
    const batch = claimed.data as unknown as Delivery[];
    if (!batch.length) break;

    let files: Files;
    try {
      files = await loadFiles(supabase, batch.map((d) => d.send_id), downloads);
    } catch (error) {
      result.left += batch.length;
      return { error: "Couldn't load sends", detail: `loading attachments failed: ${error instanceof Error ? error.message : String(error)}` };
    }
    result.begun = true;

    for (const [i, delivery] of batch.entries()) {
      if (now() > result.deadline) {
        result.left += batch.length - i;
        break;
      }
      // Never send the survey email without its link: it stays ready and goes in the next run.
      if (missingSurveyLink(delivery)) {
        console.error("[automatic-emails] held a send with no survey link:", delivery.send_id);
        result.held++;
        result.left++;
        continue;
      }
      // A file that can't be read fails the send (tried again next run), so it never goes out without it.
      let sent: SendResult;
      try {
        const attachments = await files.filesFor(delivery.send_id);
        sent = await sender.send({ ...renderDelivery(delivery, origin, fallbacks, footer), attachments });
      } catch (error) {
        sent = { ok: false, error: error instanceof Error ? error.message : String(error) };
      }
      if (sent.ok) result.sent++;
      else result.failed++;
      // An email that went but isn't recorded goes again in a later run, so don't send more until recording works.
      // A failed send is recorded once: an unrecorded failure is just tried again without counting.
      const recorded = await record(supabase, delivery.send_id, sent, sent.ok ? RECORD_RETRY_MS.length : 0, sleep);
      if (!recorded && sent.ok) {
        result.left += batch.length - i - 1;
        return { error: "Couldn't record sends", detail: `stopped: record_send_result failed for ${delivery.send_id}` };
      }
    }
  }
  return null;
}

async function logged(name: string, call: PromiseLike<{ error: { message: string } | null }>) {
  try {
    const { error } = await call;
    if (error) console.error(`[automatic-emails] ${name} failed:`, error.message);
  } catch (thrown) {
    console.error(`[automatic-emails] ${name} failed:`, thrown instanceof Error ? thrown.message : thrown);
  }
}

async function record(supabase: Client, sendId: string, sent: SendResult, retries: number, sleep: (ms: number) => Promise<void>) {
  for (let attempt = 0; ; attempt++) {
    let error: string;
    try {
      const recorded = await supabase.rpc("record_send_result", {
        p_send_id: sendId,
        p_provider_message_id: sent.ok ? sent.messageId : null,
        p_error: sent.ok ? null : sent.error,
      });
      if (!recorded.error) return true;
      error = recorded.error.message;
    } catch (thrown) {
      error = thrown instanceof Error ? thrown.message : String(thrown);
    }
    console.error("[automatic-emails] record_send_result failed:", sendId, error);
    if (attempt >= retries) return false;
    await sleep(RECORD_RETRY_MS[attempt]);
  }
}

function wait(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}
