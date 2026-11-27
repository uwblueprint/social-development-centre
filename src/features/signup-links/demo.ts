import { slugify, type SignupLink } from "./links";

/** Demo data for reviewing the screen without Supabase (NEXT_PUBLIC_DEMO_DATA=1). Newest first. */
export const demoSignupLinks: SignupLink[] = [
  { id: "l6", name: "Library pop-up: Kitchener", slug: "library-pop-up-kitchener", clicks: 118, joins: 52 },
  { id: "l5", name: "Volunteer open house", slug: "volunteer-open-house", clicks: 96, joins: 31 },
  { id: "l4", name: "Newcomer welcome night", slug: "newcomer-welcome-night", clicks: 64, joins: 47 },
  {
    id: "l3",
    name: "Community conversation on housing, tenant rights and eviction prevention: Waterloo Region town hall",
    slug: "community-conversation-on-housing-tenant-rights-and-eviction-prevention-waterloo-region-town-hall",
    clicks: 73,
    joins: 22,
  },
  { id: "l2", name: "Fall community fair", slug: "fall-community-fair", clicks: 482, joins: 37 },
  { id: "l1", name: "Summer block party", slug: "summer-block-party", clicks: 207, joins: 58 },
];

/** The slug for a name, with -2, -3 and so on added when another link already has it (as the database does). */
export function uniqueSlug(name: string, taken: string[]): string {
  const base = slugify(name);
  let slug = base;
  for (let n = 2; taken.includes(slug); n += 1) slug = `${base}-${n}`;
  return slug;
}
