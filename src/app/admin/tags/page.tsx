import type { Metadata } from "next";
import { listAutomaticEmails } from "@/features/automatic-emails/queries";
import { requireAdmin } from "@/features/auth/session";
import { listDirectoryTags } from "@/features/members/queries";
import { countPeopleByTag } from "@/features/tags/queries";
import { DEMO_DATA } from "@/lib/demoData";
import { toUsageEmail, type TagsInitial } from "./data";
import { TagsScreen } from "./TagsScreen";

export const metadata: Metadata = { title: "Tags" };

/** A part that fails is null, so it shows its own error instead of taking the page down. */
async function settle<T>(what: string, load: Promise<T>): Promise<T | null> {
  try {
    return await load;
  } catch (error) {
    console.error(`[tags] ${what} failed:`, error && typeof error === "object" && "message" in error ? String(error.message) : error);
    return null;
  }
}

/**
 * Tags: every tag in one list (by colour, then A to Z), with how many people have it and which automatic emails use
 * it, each renamed, recoloured and deleted in place. On demo data (NEXT_PUBLIC_DEMO_DATA=1) it runs on People's and Automatic emails'
 * demo data and the State lab; otherwise it reads Supabase.
 */
export default async function Tags() {
  if (DEMO_DATA) return <TagsScreen />;

  await requireAdmin();
  const [tags, people, emails] = await Promise.all([
    settle("tags", listDirectoryTags()),
    settle("people counts", countPeopleByTag()),
    settle("automatic emails", listAutomaticEmails()),
  ]);
  const initial: TagsInitial = { tags, people, emails: emails && emails.map(toUsageEmail) };
  return <TagsScreen initial={initial} />;
}
