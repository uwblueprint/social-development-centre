import type { Metadata } from "next";
import { getAccount } from "@/features/account/queries";
import { requireAdmin } from "@/features/auth/session";
import { getEmailFooter } from "@/features/email-footer/queries";
import { getAlertSettings } from "@/features/notifications/alertQueries";
import { getReplyTo } from "@/features/reply-to/queries";
import { DEMO_DATA } from "@/lib/demoData";
import { SettingsPage } from "./SettingsPage";

export const metadata: Metadata = { title: "Settings" };

/** Preview the only-admin state with ?state=only-admin (demo data only). */
export default async function SettingsDesign({ searchParams }: PageProps<"/admin/settings">) {
  if (DEMO_DATA) {
    const { state } = await searchParams;
    return <SettingsPage onlyAdmin={state === "only-admin"} />;
  }

  const me = await requireAdmin();
  // A failure throws to the admin error screen (Try again). Saving the footer from a default it couldn't load would overwrite the real one.
  const [account, footer, alerts, replyTo] = await Promise.all([
    getAccount(),
    getEmailFooter(),
    getAlertSettings(),
    getReplyTo().catch((error: unknown) => {
      console.error("Settings: reply-to failed:", error instanceof Error ? error.message : error);
      return null;
    }),
  ]);
  return (
    <SettingsPage
      initial={{
        name: `${account.firstName} ${account.lastName}`.trim(),
        email: me.email,
        footer,
        onlyAdmin: account.onlyAdmin,
        replyTo,
        alerts,
      }}
    />
  );
}
