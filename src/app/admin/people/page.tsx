import type { Metadata } from "next";
import { requireAdmin } from "@/features/auth/session";
import { listDirectory, listDirectoryTags } from "@/features/members/queries";
import { listTiers } from "@/features/tiers/queries";
import { DEMO_DATA } from "@/lib/demoData";
import { MemberDirectory } from "./MemberDirectory";
import { localDay, toMembers, type PeopleInitial } from "./real";

export const metadata: Metadata = { title: "People" };

// Room for the emails this page's actions send once their response has gone.
export const maxDuration = 60;

/**
 * Member directory: the list of everyone, with each person's page in a side panel (?person=<id>). On demo data
 * (NEXT_PUBLIC_DEMO_DATA=1) it runs on the demo people and the State lab; otherwise it reads Supabase. The list and
 * the tags load on their own, so one failing shows its own error and the other still works.
 */
export default async function People() {
  if (DEMO_DATA) return <MemberDirectory />;

  await requireAdmin();
  const [list, tags, tiers] = await Promise.allSettled([listDirectory(), listDirectoryTags(), listTiers()]);
  if (list.status === "rejected") console.error("[people] list failed:", errorText(list.reason));
  if (tags.status === "rejected") console.error("[people] tags failed:", errorText(tags.reason));
  if (tiers.status === "rejected") console.error("[people] tiers failed:", errorText(tiers.reason));
  const initial: PeopleInitial = {
    members: list.status === "fulfilled" ? toMembers(list.value.people, list.value.payments) : null,
    tags: tags.status === "fulfilled" ? tags.value : null,
    tiers: tiers.status === "fulfilled" ? tiers.value.map((t) => ({ id: t.id, name: t.name, price: t.priceCad })) : null,
    /* Read per request, not at module load, so a long-running server doesn't keep yesterday's date. */
    today: localDay(new Date().toISOString()),
  };
  return <MemberDirectory initial={initial} />;
}

const errorText = (e: unknown) => (e && typeof e === "object" && "message" in e ? String(e.message) : String(e));
