import type { Metadata } from "next";
import { AccountSettings } from "@/features/account/AccountSettings";
import { getAccount } from "@/features/account/queries";
import { getEmailFooter } from "@/features/email-footer/queries";
import { getAlertSettings } from "@/features/notifications/alertQueries";

export const metadata: Metadata = { title: "Settings" };

// Your name, the email footer, email alerts and deleting your account. Reply-to joins this page when its
// backend lands (see docs/backend/settings.md).
export default async function SettingsRoute() {
  const [account, footer, alerts] = await Promise.all([getAccount(), getEmailFooter(), getAlertSettings()]);
  return <AccountSettings account={account} footer={footer} alerts={alerts} />;
}
