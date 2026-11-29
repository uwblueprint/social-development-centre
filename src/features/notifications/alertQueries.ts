import "server-only";
import { listAdmins } from "@/features/admins/queries";
import { createClient } from "@/lib/supabase/server";
import { ALERTS, type AlertAdmin, type AlertRecipients } from "./alerts";

/** Settings' email alerts: who's on each one, and the admins who can be. */
export async function getAlertSettings(): Promise<{ recipients: AlertRecipients; admins: AlertAdmin[] }> {
  const supabase = await createClient();
  const [saved, admins] = await Promise.all([supabase.rpc("admin_alert_settings"), listAdmins()]);
  if (saved.error) throw saved.error;
  const stored = (saved.data ?? {}) as Partial<Record<string, string[]>>;
  const recipients = Object.fromEntries(ALERTS.map((a) => [a.key, stored[a.key] ?? []])) as AlertRecipients;
  return { recipients, admins: admins.map((a) => ({ id: a.id, name: a.name, email: a.email })) };
}
