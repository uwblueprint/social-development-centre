import { DocumentationView } from "./DocumentationTabs";
import { loadGuides } from "./load";

/**
 * The Documentation page (/admin/documentation). With no `?guide=`, a home page: search, the common jobs, every
 * section's tasks and the problems people run into. With `?guide=<id>`, that guide. Guides are
 * `docs/user-guide/admin-*.md` (load.ts); how to write them: `.claude/skills/user-docs/SKILL.md`.
 */
export async function DocumentationPage({ portal }: { portal: string }) {
  if (portal !== "admin") return null;
  const { guides, entries } = await loadGuides();
  // The AI answer needs a key on the server; without one, search still works and the Ask button doesn't show.
  const aiEnabled = Boolean(process.env.ANTHROPIC_API_KEY);
  return <DocumentationView guides={guides} entries={entries} aiEnabled={aiEnabled} />;
}
