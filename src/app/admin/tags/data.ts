/*
 * The Tags page's data: every tag with how many people have it and which automatic emails use it. On demo data it
 * comes from People's demo people and the Automatic emails demo, so the numbers match those two screens. With real
 * data page.tsx reads tags, member_tags and automatic_emails, and toScreen turns them into the same shape.
 */

import type { TagColor as KitTagColor } from "@/components/ui/Tag";
import { TAG_COLORS } from "@/components/ui/Tag";
import type { AutomaticEmail as DbEmail } from "@/features/automatic-emails/model";
import type { DirectoryTag } from "@/features/members/types";
import { emailUsesByTag, type TagEmailUse, type UsageEmail } from "@/features/tags/usage";
import { sortTags } from "@/lib/sortTags";
import { SEED, tagColor as emailDemoColor, TAGS as EMAIL_DEMO_TAGS } from "../automatic-emails/_data";
import { demoMembers, demoTags } from "../people/data";
import { tagColorOf } from "../people/real";

/** No colour is the default grey (the database stores it as `stone`). */
export type TagColor = KitTagColor | undefined;

export interface TagItem {
  /** The tag's id: stable through a rename. Demo tags get `demo:<first name>`. */
  id: string;
  name: string;
  color: TagColor;
  /** People on the People list with this tag; null when the counts couldn't load. */
  people: number | null;
}

/** What the server hands the page. A part that failed to load is null and shows its own error. */
export interface TagsInitial {
  tags: DirectoryTag[] | null;
  /** People per tag id. */
  people: Record<string, number> | null;
  emails: UsageEmail[] | null;
}

export interface TagsData {
  tags: TagItem[];
  /** Emails using each tag, by tag id; null when the emails couldn't load. */
  uses: Map<string, TagEmailUse[]> | null;
}

/** One database email as the Tags page reads it. */
export function toUsageEmail(e: DbEmail): UsageEmail {
  return {
    id: e.id,
    name: e.name,
    state: e.state,
    startTag: e.trigger === "tag_added" ? e.tag : null,
    audience: e.audience,
  };
}

export function toScreen(initial: TagsInitial): TagsData | null {
  if (!initial.tags) return null;
  return {
    tags: initial.tags.map((t) => ({ id: t.id, name: t.name, color: tagColorOf(t.color), people: initial.people ? (initial.people[t.id] ?? 0) : null })),
    uses: initial.emails ? emailUsesByTag(initial.emails) : null,
  };
}

/* ---------- demo ---------- */

const demoId = (name: string) => `demo:${name}`;

/**
 * People's demo tags, plus the tags only the Automatic emails demo uses (they have no people). People's colour wins
 * where both have the tag. Counts are People's demo people, the same list People counts.
 */
export function demoData(): TagsData {
  const counts = new Map<string, number>();
  for (const m of demoMembers) for (const t of m.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
  const byName = new Map<string, TagItem>();
  for (const t of demoTags) byName.set(t.name, { id: demoId(t.name), name: t.name, color: t.color, people: counts.get(t.name) ?? 0 });
  for (const name of EMAIL_DEMO_TAGS) {
    if (!byName.has(name)) byName.set(name, { id: demoId(name), name, color: emailDemoColor(name), people: counts.get(name) ?? 0 });
  }
  const emails: UsageEmail[] = SEED.map((e) => {
    const id = (name: string) => byName.get(name)?.id ?? demoId(name);
    return {
      id: e.id,
      name: e.name,
      state: e.state,
      startTag: e.trigger === "tag" ? id(e.tag) : null,
      audience: { rows: e.audience.rows, only: e.audience.only.map(id), require: e.audience.require.map(id), never: e.audience.never.map(id) },
    };
  });
  return { tags: [...byName.values()], uses: emailUsesByTag(emails) };
}

const WORDS = ["Garden", "Youth", "Board", "Kitchen", "Tenant", "Choir", "Library", "Transit", "Clinic", "Market", "Repair", "Arts", "Seniors", "Sports"];
const KINDS = ["volunteer", "regular", "donor", "group", "contact", "lead", "helper", "member", "partner", "speaker", "team", "circle", "night", "fund"];

/** The lab's Many items: 200 tags spread across every colour, keeping the real ones first. */
export function manyTags(tags: TagItem[]): TagItem[] {
  const out = [...tags];
  const palette: TagColor[] = [...TAG_COLORS, undefined];
  for (let i = 0; out.length < 200; i++) {
    const name = `${WORDS[i % WORDS.length]} ${KINDS[Math.floor(i / WORDS.length) % KINDS.length]}${i >= WORDS.length * KINDS.length ? ` ${i}` : ""}`;
    if (out.some((t) => t.name === name)) continue;
    out.push({ id: `demo:many:${name}`, name, color: palette[(i * 7) % palette.length], people: (i * 37) % 140 });
  }
  return out;
}

const LONG_NAMES = [
  "Community lunch regulars from the Kitchener and Waterloo neighbourhood associations",
  "Tenant organizers who asked for Saturday morning meetings at the library",
];

/** The lab's Long text: the first tags get long names. */
export function longTags(tags: TagItem[]): TagItem[] {
  return tags.map((t, i) => (i < LONG_NAMES.length ? { ...t, name: LONG_NAMES[i] } : t));
}

/** Tags in the one shared order: by colour, grey last, then A to Z. */
export const ordered = (tags: TagItem[]) => sortTags(tags, (t) => t.name, (t) => t.color);

/** The colour's name, as People's tag manager says it. */
export const colorName = (c: TagColor) => (c ? c[0].toUpperCase() + c.slice(1) : "Grey");

/** The colour's key in the URL (?color=sky); grey is `grey`. */
export const colorKey = (c: TagColor) => c ?? "grey";

export function colorFromKey(key: string | null): TagColor | null {
  if (key === "grey") return undefined;
  return (TAG_COLORS as readonly string[]).includes(key ?? "") ? (key as KitTagColor) : null;
}
