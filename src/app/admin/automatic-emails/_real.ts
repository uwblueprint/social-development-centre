/*
 * The bridge between the database's automatic emails (src/features/automatic-emails: tag ids, the stored trigger
 * names) and the design's (tag names, its own trigger names). The screen works in names, as the design does;
 * every write goes back through these so the database only ever sees ids. Tag names are unique (tags_name_key),
 * and the page keeps the tag list it loaded with, so a name always maps back to the id it came from. Tiers work
 * the same way; "Gifted membership" is stored as GIFTED_TIER_ID.
 */

import type { TagColor } from "@/components/ui/Tag";
import { TAG_COLORS as TAG_PALETTE } from "@/components/ui/Tag";
import { sortTagNames } from "@/lib/sortTags";
import type { FooterDoc } from "@/features/email-footer/doc";
import { patchFromEmail } from "@/features/automatic-emails/mapping";
import type { AutomaticEmail as DbEmail, Recipient, TagOption, TierOption, Trigger as DbTrigger } from "@/features/automatic-emails/model";
import { GIFTED_MEMBERSHIP, GIFTED_TIER_ID } from "@/features/tiers/gifted";
import type { Json } from "@/lib/supabase/database.types";
import type { AutomaticEmail, EligibleMember, Trigger } from "./_data";

/** What the server page hands the screen. A part that failed to load is null. */
export interface RealInitial {
  emails: DbEmail[] | null;
  tags: TagOption[] | null;
  tiers: TierOption[] | null;
  fallbacks: Record<string, string> | null;
  footer: FooterDoc | null;
  replyTo: string | null;
}

const TO_DESIGN: Record<DbTrigger, Trigger> = {
  join_any: "join_any",
  join_no_referral: "join_noref",
  join_referral: "join_ref",
  refers: "refers",
  referral_joins: "ref_joins",
  tag_added: "tag",
  on_date: "on_date",
  cancelled: "cancelled",
};
const TO_DB = Object.fromEntries(Object.entries(TO_DESIGN).map(([db, design]) => [design, db])) as Record<Trigger, DbTrigger>;

/** A tag the list no longer has (deleted since). Only trashed emails can still point at one (delete_tag). */
const GONE = "a deleted tag";

export interface TagCatalog {
  /** Names in the one tag order: by colour in palette order, then A to Z (src/lib/sortTags.ts). */
  names: string[];
  color: (name: string) => TagColor | undefined;
  id: (name: string) => string | undefined;
  name: (id: string) => string;
  /** Tier names: the ones still offered in the order admins set, archived ones an email uses, then "Gifted membership". */
  tiers: string[];
  tierId: (name: string) => string | undefined;
  tierName: (id: string) => string | undefined;
}

export function tagCatalog(tags: TagOption[], tiers: TierOption[], emails: DbEmail[]): TagCatalog {
  const used = new Set(emails.flatMap((e) => [...(e.audience.tiers ?? []), ...(e.audience.notTiers ?? [])]));
  const tierIdByName = new Map<string, string>();
  for (const t of [...tiers.filter((x) => !x.archived), ...tiers.filter((x) => x.archived && used.has(x.id))]) {
    if (!tierIdByName.has(t.name)) tierIdByName.set(t.name, t.id);
  }
  tierIdByName.set(GIFTED_MEMBERSHIP, GIFTED_TIER_ID);
  const tierNameById = new Map([...tiers.map((t) => [t.id, t.name] as const), [GIFTED_TIER_ID, GIFTED_MEMBERSHIP] as const]);
  const byId = new Map(tags.map((t) => [t.id, t]));
  const idByName = new Map(tags.map((t) => [t.name, t.id]));
  const colorByName = new Map(tags.map((t) => [t.name, (TAG_PALETTE as readonly string[]).includes(t.color) ? (t.color as TagColor) : undefined]));
  // Ids the list doesn't know get one name each, kept here so they still save back to themselves.
  const gone = new Map<string, string>();
  return {
    // The one tag order (src/lib/sortTags.ts).
    names: sortTagNames(
      tags.map((t) => t.name),
      Object.fromEntries(colorByName),
    ),
    color: (n) => colorByName.get(n),
    id: (n) => idByName.get(n) ?? [...gone].find(([, label]) => label === n)?.[0],
    name: (id) => {
      const t = byId.get(id);
      if (t) return t.name;
      if (!gone.has(id)) gone.set(id, gone.size ? `${GONE} (${gone.size + 1})` : GONE);
      return gone.get(id)!;
    },
    tiers: [...tierIdByName.keys()],
    tierId: (n) => tierIdByName.get(n),
    tierName: (id) => tierNameById.get(id),
  };
}

/** One database email as the design draws it. */
export function toDesign(e: DbEmail, tags: TagCatalog): AutomaticEmail {
  const names = (ids: string[]) => ids.map(tags.name);
  const tierNames = (ids: string[] = []) => [...new Set(ids.map(tags.tierName).filter((x): x is string => !!x))];
  return {
    id: e.id,
    name: e.name,
    description: e.description,
    trigger: TO_DESIGN[e.trigger] ?? "join_any",
    // A tag to start from is only stored for tag emails; others keep the first tag, ready if the trigger changes.
    tag: e.tag ? tags.name(e.tag) : e.trigger === "tag_added" ? "" : (tags.names[0] ?? ""),
    delay: e.delay,
    days: e.days,
    unit: e.unit,
    sendOn: e.sendOn,
    daysEdited: e.daysEdited,
    audience: {
      rows: e.audience.rows,
      only: names(e.audience.only),
      require: names(e.audience.require),
      never: names(e.audience.never),
      joined: e.audience.joined,
      tiers: tierNames(e.audience.tiers),
      notTiers: tierNames(e.audience.notTiers),
    },
    mode: e.mode,
    state: e.state,
    subject: e.subject,
    subjectDoc: e.subjectDoc,
    body: e.body,
    attachments: e.attachments?.length ?? 0,
    files: e.attachments ?? [],
    edited: e.edited,
    approved: e.approved,
    waiting: e.waiting,
    wasPublished: e.wasPublished,
    sendToUnsubscribed: e.sendToUnsubscribed,
    tierIds: { tiers: e.audience.tiers ?? [], notTiers: e.audience.notTiers ?? [] },
  };
}

/** The draft as save_automatic_email's patch, in ids. ProseMirror's prototype-less attrs become plain objects. */
export function toPatch(e: AutomaticEmail, tags: TagCatalog): Record<string, Json> {
  const ids = (names: string[]) => names.map(tags.id).filter((x): x is string => !!x);
  const tierIds = (names: string[] = [], loaded: string[] = [], other: string[] = []) => {
    const kept = loaded.filter((id) => names.includes(tags.tierName(id) ?? ""));
    const keptNames = kept.map(tags.tierName);
    const added = names
      .filter((n) => !keptNames.includes(n))
      .flatMap((n) => {
        const moved = other.filter((id) => tags.tierName(id) === n);
        const id = tags.tierId(n);
        return moved.length ? moved : id ? [id] : [];
      });
    return [...new Set([...kept, ...added])];
  };
  const db: DbEmail = {
    id: e.id,
    name: e.name,
    description: e.description,
    trigger: TO_DB[e.trigger],
    tag: e.trigger === "tag" ? (tags.id(e.tag) ?? null) : null,
    delay: e.delay,
    days: e.days,
    unit: e.unit ?? "days",
    sendOn: e.trigger === "on_date" ? (e.sendOn ?? "") : "",
    daysEdited: e.daysEdited,
    audience: {
      rows: e.audience.rows,
      only: ids(e.audience.only),
      require: ids(e.audience.require),
      never: ids(e.audience.never),
      joined: e.audience.joined,
      tiers: tierIds(e.audience.tiers, e.tierIds?.tiers, e.tierIds?.notTiers),
      notTiers: tierIds(e.audience.notTiers, e.tierIds?.notTiers, e.tierIds?.tiers),
    },
    mode: e.mode,
    sendToUnsubscribed: e.sendToUnsubscribed,
    state: e.state,
    subject: e.subject,
    subjectDoc: e.subjectDoc,
    body: e.body,
    edited: 0,
    approved: 0,
    waiting: 0,
  };
  return JSON.parse(JSON.stringify(patchFromEmail(db))) as Record<string, Json>;
}

/** The Outbox's queue for one email as the design's member rows, one row per person (their soonest send). */
export function toEligible(recipients: Recipient[]): EligibleMember[] {
  const seen = new Set<string>();
  const out: EligibleMember[] = [];
  for (const r of [...recipients].sort((a, b) => a.dueOn.localeCompare(b.dueOn))) {
    if (seen.has(r.personId)) continue;
    seen.add(r.personId);
    out.push({ name: r.name, email: r.email, joined: "", sendDate: r.sendDate, sendIso: r.dueOn });
  }
  return out;
}

