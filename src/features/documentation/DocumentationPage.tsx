import { listAutomaticEmails } from "@/features/automatic-emails/queries";
import { listMembers } from "@/features/members/queries";
import { listSignupLinks } from "@/features/signup-links/queries";
import { DEMO_DATA } from "@/lib/demoData";
import { DocumentationView, type SetupProgress } from "./DocumentationTabs";
import { loadGuides } from "./load";

/** Reads how far SDC has got with setup. A read that fails leaves its step unmarked rather than blocking the page. */
async function setupProgress(): Promise<SetupProgress> {
  // Demo data has welcome emails, links and members, so the demo shows a team that's set up.
  if (DEMO_DATA) return { emails: true, link: true, people: true };
  const [emails, links, people] = await Promise.allSettled([listAutomaticEmails(), listSignupLinks(), listMembers()]);
  return {
    emails: emails.status === "fulfilled" ? emails.value.some((e) => e.state === "published") : undefined,
    link: links.status === "fulfilled" ? links.value.length > 0 : undefined,
    people: people.status === "fulfilled" ? people.value.length > 0 : undefined,
  };
}

/**
 * The Documentation page (/admin/documentation). With no `?guide=`, a home page: search, the quickstart, the common
 * jobs and every page's guide. With `?guide=<id>`, that guide. Guides are `docs/user-guide/admin-*.md` (load.ts);
 * how to write them: `.claude/skills/user-docs/SKILL.md`.
 */
export async function DocumentationPage({ portal }: { portal: string }) {
  if (portal !== "admin") return null;
  const [{ guides, entries }, progress] = await Promise.all([loadGuides(), setupProgress()]);
  // The AI answer needs a key on the server; without one, search still works and the Ask button doesn't show.
  const aiEnabled = Boolean(process.env.ANTHROPIC_API_KEY);
  return <DocumentationView guides={guides} entries={entries} aiEnabled={aiEnabled} progress={progress} />;
}
