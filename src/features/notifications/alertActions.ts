"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/features/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { AlertRecipients } from "./alerts";

export type SaveAlertsResult = { ok: true } | { ok: false; message: string };

/** Saves who's emailed for each alert, for every admin. All of them save, or none do. */
export async function saveAlerts(recipients: Partial<AlertRecipients>): Promise<SaveAlertsResult> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_admin_alerts", { p_alerts: recipients });
  if (error) {
    console.error("set_admin_alerts failed:", error.message);
    // 22023: someone picked was removed as an admin since the page loaded.
    return {
      ok: false,
      message:
        error.code === "22023"
          ? "Someone you picked is no longer an admin. Reload the page and try again."
          : "We couldn’t save the alerts. Try again.",
    };
  }
  revalidatePath("/admin/settings");
  return { ok: true };
}
