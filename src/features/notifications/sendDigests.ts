import type { Sender } from "@/features/automatic-emails/sender";
import type { createSecretClient } from "@/lib/supabase/secret";
import { renderDigest, type Digest } from "./digest";

type Db = Pick<NonNullable<ReturnType<typeof createSecretClient>>, "rpc">;

/**
 * The notifications digest: each admin on any alert in Settings gets one email from Potluck with what's new for
 * theirs since their last one, and their To do still open. Run after the Outbox notifications, so those are current.
 * Nothing new, no email. Recorded per admin once sent, so a second run sends nothing twice; a failed one is tried
 * again tomorrow with anything newer added. Never fails the run: member emails have already gone.
 *
 * Stops at `deadline` (the run's, a time in ms): the function is killed soon after, and a digest sent but not yet
 * recorded would go again tomorrow. Admins left over (`left`) get theirs in the next run.
 */
export async function sendAlertEmails(supabase: Db, sender: Sender, origin: string, deadline: number, now: () => number = Date.now) {
  const digests = await supabase.rpc("admin_alert_digests");
  if (digests.error) {
    console.error("[admin-alerts] admin_alert_digests failed:", digests.error.message);
    return { sent: 0, failed: 0, left: 0 };
  }
  const rows = digests.data as unknown as Digest[];
  // A database without 20261202001300_alert_digest_todo.sql: rendering would show nothing and recording would skip
  // everything, so wait for the migration instead.
  if (rows.some((d) => d.since == null)) {
    console.error("[admin-alerts] admin_alert_digests() is the old version: apply 20261202001300_alert_digest_todo.sql. No digests sent or recorded.");
    return { sent: 0, failed: 0, left: 0 };
  }
  let sent = 0;
  let failed = 0;
  let left = 0;
  for (const digest of rows) {
    if (now() > deadline) {
      left++;
      continue;
    }
    const email = renderDigest(digest, origin);
    const result = email ? await sender.send(email) : null;
    if (result && !result.ok) {
      console.error("[admin-alerts] couldn't send to", digest.person_id, result.error);
      failed++;
      continue;
    }
    // Straight after the send. Nothing showable is recorded too, so the same malformed rows aren't looked at every day.
    const recorded = await supabase.rpc("record_admin_alert_sent", { p_person_id: digest.person_id, p_through: digest.through });
    if (recorded.error) console.error("[admin-alerts] record_admin_alert_sent failed:", digest.person_id, recorded.error.message);
    if (result) sent++;
  }
  if (left) console.warn(`[admin-alerts] out of time: ${left} digest(s) left for the next run`);
  return { sent, failed, left };
}
