import "server-only";
import { createClient } from "@/lib/supabase/server";
import { demoMembers, fullName } from "@/app/admin/people/data";
import { DEMO_EMAILS } from "./demo";
import { loadGuides } from "@/features/documentation/load";
import { displayName } from "@/features/automatic-emails/model";
import type { DocHit, EmailHit, Loaded, PersonHit, SearchIndex } from "./types";
import { DEMO_DATA } from "@/lib/demoData";

/** On demo data (src/lib/demoData.ts), search runs on the demo people and emails. */
const demo = () => DEMO_DATA;

/** PostgREST returns at most 1,000 rows a request. */
const PAGE = 1000;

/**
 * Everyone on the People page and every automatic email, for the palette to filter in the browser.
 * About 150 people, so one small list beats a query per keystroke (see docs/backend/command-k.md for
 * when to change that). Row-level security limits both tables to admins, on top of the route's check.
 */
export async function getSearchIndex(): Promise<SearchIndex> {
  const docs = await getDocs();
  if (demo()) {
    const items = demoMembers.map((m): PersonHit => ({ id: m.id, name: fullName(m) === m.email ? null : fullName(m), email: m.email }));
    return { people: { status: "ok", items }, emails: { status: "ok", items: DEMO_EMAILS }, docs };
  }

  const supabase = await createClient();
  const everyMember = async () => {
    const rows: { person: { id: string; email: string; full_name: string | null; deleted_at: string | null } }[] = [];
    for (let from = 0; ; from += PAGE) {
      const page = await supabase
        .from("memberships")
        .select("person:people!person_id(id, email, full_name, deleted_at)")
        .order("person_id")
        .range(from, from + PAGE - 1);
      if (page.error) return { data: null, error: page.error };
      rows.push(...page.data);
      if (page.data.length < PAGE) return { data: rows, error: null };
    }
  };
  const [people, emails] = await Promise.all([
    everyMember(),
    supabase.from("automatic_emails").select("id, name").neq("state", "trash").order("created_at", { ascending: true }),
  ]);

  return {
    docs,
    people: loaded(people, (rows) =>
      rows
        .filter(({ person }) => !person.deleted_at)
        .map(({ person }): PersonHit => ({ id: person.id, name: person.full_name, email: person.email })),
    ),
    emails: loaded(emails, (rows): EmailHit[] => rows.map((e) => ({ id: e.id, name: displayName(e) }))),
  };
}

/** Documentation reads the same guide files in demo and real mode. Read once per server in production. */
let docsCache: Promise<DocHit[]> | null = null;
async function getDocs(): Promise<Loaded<DocHit>> {
  try {
    const read = () => loadGuides().then(({ entries }) => entries);
    const entries = process.env.NODE_ENV === "production" ? await (docsCache ??= read()) : await read();
    return { status: "ok", items: entries };
  } catch (error) {
    docsCache = null;
    console.error("[search] documentation", error);
    return { status: "error" };
  }
}

function loaded<Row, T>(
  result: { data: Row[] | null; error: { message: string } | null },
  map: (rows: Row[]) => T[],
): Loaded<T> {
  if (result.error || !result.data) {
    console.error("[search]", result.error?.message);
    return { status: "error" };
  }
  return { status: "ok", items: map(result.data) };
}
