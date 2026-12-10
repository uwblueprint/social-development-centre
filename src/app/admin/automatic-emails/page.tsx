import { requireAdmin } from "@/features/auth/session";
import { getFallbacks, listAutomaticEmails, listTagOptions, listTierOptions } from "@/features/automatic-emails/queries";
import { getEmailFooter } from "@/features/email-footer/queries";
import { getReplyTo } from "@/features/reply-to/queries";
import { DEMO_DATA } from "@/lib/demoData";
import { AutomaticEmails } from "./_components/AutomaticEmails";
import type { RealInitial } from "./_real";

export const metadata = { title: "Automatic emails" };

/** A part that fails is null, so it shows its own error state instead of taking the page down. */
async function settle<T>(what: string, load: Promise<T>): Promise<T | null> {
  try {
    return await load;
  } catch (error) {
    console.error(`Automatic emails: ${what} failed:`, error instanceof Error ? error.message : error);
    return null;
  }
}

/**
 * Automatic emails: the list, and one email in its editor (?email=). With NEXT_PUBLIC_DEMO_DATA=1 it runs on the
 * design's demo data, where `?empty` and `?failSaves` switch on its test scenarios.
 */
export default async function AutomaticEmailsPage({ searchParams }: PageProps<"/admin/automatic-emails">) {
  if (DEMO_DATA) {
    const params = await searchParams;
    return <AutomaticEmails empty={"empty" in params} failSaves={"failSaves" in params} />;
  }
  await requireAdmin();
  const [emails, tags, tiers, fallbacks, footer, replyTo] = await Promise.all([
    settle("emails", listAutomaticEmails()),
    settle("tags", listTagOptions()),
    settle("tiers", listTierOptions()),
    settle("fallbacks", getFallbacks()),
    settle("footer", getEmailFooter()),
    settle("reply-to", getReplyTo()),
  ]);
  const initial: RealInitial = { emails, tags, tiers, fallbacks, footer, replyTo };
  return <AutomaticEmails empty={false} failSaves={false} initial={initial} />;
}
