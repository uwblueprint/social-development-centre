import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizeEmail } from "@/lib/email";
import type { Database } from "@/lib/supabase/database.types";

/**
 * The spreadsheet import's tag step: each tag named in `lists`, created when new (create_tag matches names
 * case-insensitively) and added with tag_members to everyone whose email has it. A tag that fails is logged and the
 * rest still go on; returns false if any failed. Anything tagged stays tagged.
 */
export async function tagImported(
  supabase: Pick<SupabaseClient<Database>, "from" | "rpc">,
  lists: { email: string; tags: string[] }[],
): Promise<boolean> {
  const fail = (what: string, error: { message: string }) => {
    console.error(`${what} failed:`, error.message);
    return false;
  };
  const wanted = new Map<string, { name: string; emails: Set<string> }>();
  for (const { email, tags } of lists) {
    const e = normalizeEmail(email);
    if (!e) continue;
    for (const name of tags) {
      const key = name.trim().toLowerCase();
      if (!key) continue;
      const entry = wanted.get(key) ?? { name: name.trim(), emails: new Set<string>() };
      entry.emails.add(e);
      wanted.set(key, entry);
    }
  }
  if (!wanted.size) return true;

  const emails = [...new Set([...wanted.values()].flatMap((w) => [...w.emails]))];
  const idOf = new Map<string, string>();
  for (const list of chunks(emails, 200)) {
    const { data, error } = await supabase.from("people").select("id, email").in("email", list).is("deleted_at", null);
    if (error) return fail("importPeople lookup", error);
    for (const p of data) idOf.set(p.email, p.id);
  }
  let ok = true;
  for (const { name, emails: tagged } of wanted.values()) {
    const tag = await supabase.rpc("create_tag", { p_name: name });
    if (tag.error) {
      ok = fail("create_tag", tag.error);
      continue;
    }
    const ids = [...tagged].map((e) => idOf.get(e)).filter((id): id is string => Boolean(id));
    for (const list of chunks(ids, 500)) {
      const { error } = await supabase.rpc("tag_members", { p_tag_id: tag.data, p_person_ids: list });
      if (error) ok = fail("tag_members", error);
    }
  }
  return ok;
}

export function chunks<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}
