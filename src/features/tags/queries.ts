import "server-only";
import { createClient } from "@/lib/supabase/server";

/** Rows per request: PostgREST's default max-rows cap. */
const PAGE = 1000;

/**
 * How many people on the People list have each tag, by tag id. Counts the same people People counts (everyone with a
 * membership row), so the two pages agree. Reads every membership's tags page by page and counts here; a count RPC
 * would be cheaper at scale (docs/backend/launch-gaps/tags.md).
 */
export async function countPeopleByTag(): Promise<Record<string, number>> {
  const supabase = await createClient();
  const counts: Record<string, number> = {};
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("memberships")
      .select("person_id, person:people!person_id(member_tags!member_tags_person_id_fkey(tag_id))")
      .order("person_id")
      .range(from, from + PAGE - 1);
    if (error) throw error;
    for (const row of data ?? []) {
      for (const { tag_id } of row.person?.member_tags ?? []) counts[tag_id] = (counts[tag_id] ?? 0) + 1;
    }
    if (!data || data.length < PAGE) return counts;
  }
}
