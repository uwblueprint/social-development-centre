import "server-only";
import { createClient } from "@/lib/supabase/server";

/**
 * How many people on the People list have each tag, by tag id. Counts the same people People counts (everyone with a
 * membership row), so the two pages agree. A tag nobody has is left out; callers read it as 0.
 */
export async function countPeopleByTag(): Promise<Record<string, number>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("tag_people_counts");
  if (error) throw error;
  const counts: Record<string, number> = {};
  for (const { tag_id, people } of data ?? []) counts[tag_id] = people;
  return counts;
}
