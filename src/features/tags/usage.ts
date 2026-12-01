/*
 * Which automatic emails use which tag, and how. Shared by the Tags page's demo and real data: the demo passes tag
 * names, the real page passes tag ids (automatic_emails.conditions and trigger_tag_id store ids). Read the same way
 * the email editor reads a rule (effectiveAudience in src/app/admin/automatic-emails/_data.ts): a condition row the
 * admin removed doesn't count, the tag an email starts from isn't also a condition, and a tag sits in one list only.
 */

/** How an email uses a tag: starts when it's added, or a "Send to", "Must have" or "Exclude" condition. */
export type TagRole = "starts" | "only" | "require" | "never";

/** The order roles are listed in: what starts an email, then who it goes to, then who it leaves out. */
export const TAG_ROLES: readonly TagRole[] = ["starts", "only", "require", "never"];

/** One automatic email, with just what the Tags page reads. Trashed emails don't count as using a tag. */
export interface UsageEmail {
  id: string;
  name: string;
  /** The email's one-line description, as the automatic emails list shows it under the name. */
  description?: string;
  state: "published" | "draft" | "trash";
  /** The tag the email starts from (a "tag is added" email), or null. */
  startTag: string | null;
  audience: { rows: readonly string[]; only: readonly string[]; require: readonly string[]; never: readonly string[] };
}

export interface TagEmailUse {
  id: string;
  name: string;
  description?: string;
  draft: boolean;
  role: TagRole;
}

/** Every tag (by the key the emails use) with the emails that use it, in the emails' order. */
export function emailUsesByTag(emails: readonly UsageEmail[]): Map<string, TagEmailUse[]> {
  const out = new Map<string, TagEmailUse[]>();
  const add = (tag: string, e: UsageEmail, role: TagRole) => {
    const list = out.get(tag) ?? [];
    list.push({ id: e.id, name: e.name, description: e.description, draft: e.state === "draft", role });
    out.set(tag, list);
  };
  for (const e of emails) {
    if (e.state === "trash") continue;
    const { rows, only, require, never } = e.audience;
    const start = e.startTag;
    const nev = rows.includes("never") ? never.filter((t) => t !== start) : [];
    const req = rows.includes("require") ? require.filter((t) => t !== start && !nev.includes(t)) : [];
    const onl = rows.includes("only") ? only.filter((t) => t !== start && !nev.includes(t) && !req.includes(t)) : [];
    if (start) add(start, e, "starts");
    for (const t of new Set(onl)) add(t, e, "only");
    for (const t of new Set(req)) add(t, e, "require");
    for (const t of new Set(nev)) add(t, e, "never");
  }
  return out;
}
