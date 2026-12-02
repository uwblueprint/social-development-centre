import { DEMO_DATA } from "@/lib/demoData";
import { createClient } from "@/lib/supabase/server";
import { DocumentationView, type SetupProgress } from "./DocumentationTabs";
import { loadGuides } from "./load";

/** Reads how far SDC has got with setup. A read that fails leaves its step unmarked rather than blocking the page. */
async function setupProgress(): Promise<SetupProgress> {
  // Demo data has welcome emails, links and members, so the demo shows a team that's set up.
  if (DEMO_DATA) return { emails: true, link: true, people: true };
  const supabase = await createClient();
  const [emails, links, people] = await Promise.all([
    supabase.from("automatic_emails").select("id", { count: "exact", head: true }).eq("state", "published"),
    supabase.from("signup_links").select("id", { count: "exact", head: true }),
    supabase.from("memberships").select("person_id", { count: "exact", head: true }),
  ]);
  const any = (r: { error: unknown; count: number | null }) => (r.error || r.count === null ? undefined : r.count > 0);
  return { emails: any(emails), link: any(links), people: any(people) };
}

/**
 * The Documentation page (/admin/documentation). With no `?guide=`, a home page: search, the quickstart, the common
 * jobs and every page's guide. With `?guide=<id>`, that guide. Guides are `docs/user-guide/admin-*.md` (load.ts);
 * how to write them: `.claude/skills/user-docs/SKILL.md`.
 */
export async function DocumentationPage({ portal }: { portal: string }) {
  if (portal !== "admin") return null;
  const [{ guides, entries }, progress] = await Promise.all([loadGuides(), setupProgress()]);
  return <DocumentationView guides={guides} entries={entries} progress={progress} />;
}
