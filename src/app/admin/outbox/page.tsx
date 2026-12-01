import type { Metadata } from "next";
import { requireAdmin } from "@/features/auth/session";
import { defaultFooterDoc } from "@/features/email-footer/doc";
import { loadOutbox, type OutboxInitial } from "@/features/outbox/queries";
import { DEMO_DATA } from "@/lib/demoData";
import { OutboxPage } from "./_components/OutboxPage";

export const metadata: Metadata = { title: "Outbox" };

/**
 * On demo data (NEXT_PUBLIC_DEMO_DATA=1) the screen runs on its seed with the State lab. Otherwise it reads the
 * Automatic Emails engine (features/outbox/queries.ts). ?tab=all or ?tab=couldnt-send opens that tab; ?email= an email.
 */
export default async function Outbox({ searchParams }: PageProps<"/admin/outbox">) {
  const { tab } = await searchParams;
  const initialTab = typeof tab === "string" ? tab : undefined;
  if (DEMO_DATA) return <OutboxPage initialTab={initialTab} />;

  await requireAdmin();
  let initial: OutboxInitial;
  try {
    initial = await loadOutbox();
  } catch (error) {
    // Couldn't even start reading: the screen's own "Couldn't load the Outbox", with Try again.
    console.error("[outbox] couldn't load:", error instanceof Error ? error.message : error);
    initial = {
      today: new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto" }).format(new Date()),
      afterSend: false,
      members: [],
      templates: {},
      sends: [],
      footer: defaultFooterDoc(),
      failed: { list: true, calendar: true },
    };
  }
  return <OutboxPage initial={initial} initialTab={initialTab} />;
}
