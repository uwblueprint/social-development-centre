import { DEMO_LINKS, linkStats } from "@/lib/demo/world";
import { slugify, type SignupLink } from "./links";

/**
 * Demo data for reviewing the screen without Supabase (NEXT_PUBLIC_DEMO_DATA=1): the demo world's links, with joins
 * counted from the people who joined through each (src/lib/demo/world.ts). Newest first.
 */
export const demoSignupLinks: SignupLink[] = DEMO_LINKS.map((l) => ({ id: l.id, name: l.name, slug: l.slug, clicks: l.clicks, joins: linkStats(l.id).joins }));

/** The slug for a name, with -2, -3 and so on added when another link already has it (as the database does). */
export function uniqueSlug(name: string, taken: string[]): string {
  const base = slugify(name);
  let slug = base;
  for (let n = 2; taken.includes(slug); n += 1) slug = `${base}-${n}`;
  return slug;
}
