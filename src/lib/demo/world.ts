/*
 * The demo world: one small cast of people, and the tags, tiers, signup links, automatic emails, payments and email
 * sends that go with them. Every section's demo data derives from this file (People, Payments, Signup links, the
 * Outbox, Automatic emails, Tags, Notifications, the Community survey and Command K), so the same person shows the
 * same tier, tags, payments and emails everywhere. Demo data only (NEXT_PUBLIC_DEMO_DATA=1); real data never reads it.
 *
 * The cast is hand-written so every combination the screens need appears at least once, and no more (see CAST).
 */

import type { TagColor } from "@/components/ui/Tag";
import { GIFTED_TIER_ID } from "@/features/tiers/gifted";

/* ---------- the clock ---------- */

/** The demo's today. Every date below is fixed, so the server and the browser render the same thing. */
export const DEMO_TODAY = "2026-11-26";

/** Automatic emails started sending on this day; joins before it got the old welcome email, not these. */
export const AUTOMATIC_EMAILS_SINCE = "2026-06-01";

const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
const toIso = (d: Date) => d.toISOString().slice(0, 10);

export function addDays(iso: string, days: number): string {
  const d = toDate(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return toIso(d);
}

export function addMonths(iso: string, months: number): string {
  const d = toDate(iso);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return toIso(d);
}

/** Days from `a` to `b`. */
export const diffDays = (a: string, b: string) => Math.round((toDate(b).getTime() - toDate(a).getTime()) / 86400000);

/* ---------- tiers, tags, links, admins ---------- */

export interface WorldTier {
  id: string;
  name: string;
  /** Whole dollars a year. */
  price: number;
  /** Earlier costs, oldest first: `price` was charged to people who joined before `until`. */
  history?: { price: number; until: string }[];
}

export const DEMO_TIERS: WorldTier[] = [
  { id: "friend", name: "Friend", price: 10 },
  // Supporter was $20 a year until 1 Mar 2026; people who joined before then still pay $20.
  { id: "supporter", name: "Supporter", price: 25, history: [{ price: 20, until: "2026-03-01" }] },
  { id: "sustainer", name: "Sustainer", price: 50 },
  { id: "champion", name: "Champion", price: 100 },
];

export const tierById = (id: string | null | undefined) => DEMO_TIERS.find((t) => t.id === id);

/** What a tier cost on a date: the cost someone joining that day signs up at. */
export function demoPriceOn(tierId: string, date: string): number {
  const t = tierById(tierId);
  if (!t) return 0;
  return t.history?.find((h) => date < h.until)?.price ?? t.price;
}

/** Every tag, with its colour. `undefined` is the grey tag. Media contact has nobody on it, on purpose. */
export const DEMO_TAGS: { name: string; color: TagColor | undefined }[] = [
  { name: "Board", color: "sky" },
  { name: "Volunteer", color: "emerald" },
  { name: "Leadership donor", color: "stone" },
  { name: "Ride for Refuge", color: "amber" },
  { name: "Community lunch regular", color: "amber" },
  { name: "Tenant organizer", color: "rose" },
  { name: "Speaker", color: "rose" },
  { name: "Newcomer", color: "sky" },
  { name: "Student", color: "sky" },
  { name: "Faith community", color: undefined },
  { name: "Do not contact", color: undefined },
  { name: "Media contact", color: undefined },
];

export const tagColorOf = (name: string) => DEMO_TAGS.find((t) => t.name === name)?.color;

export interface WorldLink {
  id: string;
  name: string;
  slug: string;
  /** Times the join page was opened from the link. Joins and money come from the cast. */
  clicks: number;
}

/** Newest first. */
export const DEMO_LINKS: WorldLink[] = [
  { id: "l6", name: "Library pop-up: Kitchener", slug: "library-pop-up-kitchener", clicks: 9 },
  { id: "l5", name: "Volunteer open house", slug: "volunteer-open-house", clicks: 14 },
  { id: "l4", name: "Newcomer welcome night", slug: "newcomer-welcome-night", clicks: 22 },
  {
    id: "l3",
    name: "Community conversation on housing, tenant rights and eviction prevention: Waterloo Region town hall",
    slug: "community-conversation-on-housing-tenant-rights-and-eviction-prevention-waterloo-region-town-hall",
    clicks: 18,
  },
  { id: "l2", name: "Fall community fair", slug: "fall-community-fair", clicks: 63 },
  { id: "l1", name: "Summer block party", slug: "summer-block-party", clicks: 41 },
];

export interface WorldAdmin {
  id: string;
  name: string;
  email: string;
  signedIn: boolean;
}

/** The admins. Sarah Ranco is also a member (m29). Notes are signed with an admin's first name. */
export const DEMO_ADMINS: WorldAdmin[] = [
  { id: "a1", name: "Suhanya Ketheeswaran", email: "suhanya@waterlooregion.org", signedIn: true },
  { id: "a2", name: "Sarah Ranco", email: "sarah@waterlooregion.org", signedIn: true },
  { id: "a3", name: "Jesse Huang", email: "jesse@uwblueprint.org", signedIn: true },
  { id: "a4", name: "Carolyn Zhang", email: "carolyn@uwblueprint.org", signedIn: false },
];

/** The signed-in admin. */
export const DEMO_ME = "a1";

/* ---------- the cast ---------- */

export type PayMethod = "online" | "cash" | "cheque" | "etransfer";

/** Answers as choice ids (src/features/intake/copy.ts) and text. Missing means skipped. */
export interface SurveyAnswers {
  topics?: string[];
  topicOther?: string;
  ways?: string[];
  wayOther?: string;
  location?: string;
  time?: string;
  hopes?: string;
  frequency?: string;
  next?: string;
}

/**
 * One survey response. "intake": the intake form (version 1, no invite). "email": the survey link in an automatic
 * email; `email` is which one (SURVEY_EMAIL_IDS), and the response answers the invite that email sent them (see
 * SURVEY_INVITES). `stoppedAfter` marks an unfinished one: they answered that many questions and left.
 */
export type WorldResponse =
  | { via: "intake"; on: string; answers: SurveyAnswers }
  | { via: "email"; email: string; on: string; answers: SurveyAnswers; stoppedAfter?: number };

/** The survey's published versions and the day each was published. An invite gets the newest one on its day. */
export const SURVEY_VERSIONS = [
  { number: 1, on: "2026-09-01" },
  { number: 2, on: "2026-10-20" },
  { number: 3, on: "2026-11-12" },
];

/**
 * The automatic emails whose message carries the Community survey link: every one of them sent since version 1 is a
 * survey invite (docs/backend/community-survey.md: the survey only goes out through automatic emails).
 */
export const SURVEY_EMAIL_IDS = ["welcome", "three-month"];

export interface CastPerson {
  id: string;
  first: string;
  last: string;
  email: string;
  joinedAt: string;
  howJoined: string;
  /** The signup link they joined through. */
  source?: string;
  referredBy?: string;
  /** Referred: the day the person who referred them sent the invite (they joined on `joinedAt`). */
  referredOn?: string;
  /** Friends they referred who haven't joined yet. */
  invited?: { name: string; on: string }[];
  /** A payment that came in not linked to anyone (another PayPal email) and an admin matched to them later. */
  matched?: { of: string; payerEmail: string; by: string; on: string };
  /** Their tier over time, from the day each applies; none at all for people without a tier. */
  tiers?: { on: string; tierId: string; pays: number }[];
  /** Pays a yearly amount but was recorded without a tier (cash at an event). */
  paysWithoutTier?: number;
  method?: PayMethod;
  /** Ticked "Gift a membership": every charge pays a second, gifted membership. */
  gifts?: boolean;
  /** Their first membership ended here; they came back on `rejoinedAt`. */
  lapsedAt?: string;
  rejoinedAt?: string;
  cancelledAt?: string;
  cancelReason?: string;
  /** What happened to their latest renewal. */
  renewal?: { declined: string[]; then: "paid" | "retrying" | "stopped"; paidOn?: string };
  tags?: Record<string, string>;
  note?: { text: string; updatedAt: string; by: string };
  unsubscribedAt?: string;
  /** Their address bounces: the first email to it failed and nothing goes to it since. */
  bouncedAt?: string;
  /** An admin corrected their name or email: what it was, when and by whom. People's Activity only. */
  edited?: { what: "name" | "email"; was: string; on: string; by: string }[];
  address?: string;
  survey?: WorldResponse[];
  /** Opened a survey invite and didn't start it. Everyone with an email response opened theirs too. */
  surveyOpened?: boolean;
  /** Their bank took a payment back (a chargeback): the day of the payment, and the day it was reversed. */
  chargeback?: { of: string; on: string };
  /** People history flavour: personal emails from Suhanya, and how long the history may get. */
  personal?: number;
  cap?: number;
  extraEmails?: { title: string; at: string; by: string; body: string }[];
}

const tier = (on: string, tierId: string, pays = demoPriceOn(tierId, on)) => ({ on, tierId, pays });

/**
 * Who covers what:
 * - notes, no tags: Leo, Quinn, Rosa · tags, no notes: Farid, Fay, Bea, Xavier, Noah, Sam, Amara, Hana, Wei, Sarah,
 *   Ben, Owen · both: Dan, Margaret, Helen, Ines, Kofi, Fatima, Maria-Alexandra · neither: Grace, Tomas, Priya, Jordan,
 *   Tara, Kira, Lakshmi, Diego, Samira, Chloe, Liam
 * - no activity beyond joining: Tomas (added today; the welcome email goes tomorrow) · just joined and paid: Jordan
 * - survey finished: by the intake form Dan, Fay, Tomas, Tara, Sam, Maria-Alexandra; by an email invite Kofi, Amara
 *   (three-month check-in), Lakshmi, Wei (welcome, version 1), Fatima (version 2), Chloe (version 3) · partly: Bea
 *   (version 1), Priya (version 3) · opened an invite and didn't start: Hana, Owen, Liam
 * - no tier: Fay, Bea, Xavier (Ride for Refuge), Tomas, Quinn (added by an admin), Noah (cash, recorded without one)
 * - gifts a membership (Gifted membership): Helen (Sustainer), Priya (Supporter, joined last week), Lakshmi (Friend)
 *   · tier changed: Dan (up), Hana (down)
 * - unsubscribed: Farid, Xavier · cancelled: Leo, Kira · rejoined: Ines
 * - signup links: Amara, Kofi (l1), Lakshmi, Hana (l2), Wei (l3), Fatima, Samira (l4), Priya (l5); nobody has joined
 *   through l6 yet: Noor started there and is still approving in PayPal (PENDING_PAYER) · referred by Dan: Tara, Sam;
 *   Dan's invite to Maya Chen hasn't been taken up · matched later: Ben's 2026 payment came from another PayPal email
 * - cash: Noah · cheque: Farid · e-transfer: Rosa · declined then paid: Margaret · declined, retrying: Grace · payments stopped: Diego
 * - chargeback: Owen (his bank took back his first payment)
 * - bounced address: Samira · long name and email: Maria-Alexandra · admin who is a member: Sarah Ranco
 * - Payments only: two payments not linked to a person, and payments from a deleted person (DELETED_PAYER)
 */
export const CAST: CastPerson[] = [
  {
    id: "m1", first: "Dan", last: "Petrov", email: "dan.petrov@example.org", joinedAt: "2021-04-14", howJoined: "Existing list",
    tiers: [tier("2021-04-14", "supporter", 20), tier("2024-01-10", "sustainer")],
    tags: { Volunteer: "2021-09-20", Board: "2024-05-02" },
    address: "39 Queen St S, Kitchener, ON",
    note: { text: "Called to thank him for the referrals. Asked after his daughter, who starts at Conestoga in the fall.", updatedAt: "2026-11-15", by: "Suhanya" },
    survey: [
      { via: "intake", on: "2026-09-14", answers: { topics: ["homelessness", "housing"], ways: ["expertise"], location: "kitchener", time: "ongoing", hopes: "Hearing from people with lived experience, and not only from the experts." } },
    ],
    invited: [{ name: "Maya Chen", on: "2026-11-19" }],
    personal: 4, cap: 60,
  },
  {
    id: "m2", first: "Margaret", last: "Ellison", email: "margaret.ellison@example.org", joinedAt: "2020-10-17", howJoined: "Existing list",
    tiers: [tier("2020-10-17", "champion")],
    renewal: { declined: ["2026-10-17"], then: "paid", paidOn: "2026-10-20" },
    tags: { "Leadership donor": "2021-10-20", Board: "2023-03-14" },
    note: { text: "Birthday is March 3. Prefers email over events.", updatedAt: "2026-10-27", by: "Sarah" },
    personal: 6, cap: 60,
  },
  {
    id: "m3", first: "Helen", last: "Brooks", email: "helen.brooks@example.org", joinedAt: "2023-02-18", howJoined: "Website",
    tiers: [tier("2023-02-18", "sustainer")], gifts: true,
    tags: { Volunteer: "2023-05-01" },
    note: { text: "Pays for a gifted membership too. Glad it helps cover free memberships for people from our programs.", updatedAt: "2026-11-21", by: "Suhanya" },
    personal: 2, cap: 55,
  },
  {
    id: "m4", first: "Grace", last: "Lindqvist", email: "grace.lindqvist@example.org", joinedAt: "2022-11-18", howJoined: "Website",
    tiers: [tier("2022-11-18", "supporter", 20)],
    renewal: { declined: ["2026-11-18"], then: "retrying" },
    extraEmails: [{ title: "Can we count on you for another year?", at: "2026-11-22", by: "Suhanya", body: "Hi Grace,\n\nYour card didn't go through for this year's renewal. PayPal will try again on Nov 29. If anything's made it hard to stay involved, just reply and tell me.\n\nSuhanya" }],
    personal: 2, cap: 52,
  },
  {
    id: "m5", first: "Farid", last: "Nasser", email: "farid.nasser@example.org", joinedAt: "2023-11-05", howJoined: "Community lunch",
    tiers: [tier("2023-11-05", "supporter", 20)], method: "cheque",
    tags: { Volunteer: "2025-08-28", "Do not contact": "2026-10-27" }, unsubscribedAt: "2026-10-27",
    personal: 1, cap: 40,
  },
  {
    id: "m6", first: "Leo", last: "Fontaine", email: "leo.fontaine@example.org", joinedAt: "2023-08-20", howJoined: "Website",
    tiers: [tier("2023-08-20", "friend")], cancelledAt: "2025-08-20", cancelReason: "moving away",
    note: { text: "Moved to Halifax in the summer. Said he'd like to rejoin if he's ever back in the region.", updatedAt: "2025-08-22", by: "Suhanya" },
    personal: 1, cap: 38,
  },
  {
    id: "m7", first: "Ines", last: "Duarte", email: "ines.duarte@example.org", joinedAt: "2022-03-09", howJoined: "Website",
    tiers: [tier("2022-03-09", "supporter", 20)], lapsedAt: "2024-03-09", rejoinedAt: "2026-02-14",
    tags: { Volunteer: "2022-06-01" },
    note: { text: "Took time off after her second baby was born. Asked us to hold her place and rejoined in February.", updatedAt: "2026-02-14", by: "Suhanya" },
    personal: 2, cap: 50,
  },
  {
    id: "m8", first: "Fay", last: "Underhill", email: "fay.underhill@example.org", joinedAt: "2026-10-18", howJoined: "Ride for Refuge",
    edited: [{ what: "name", was: "Fay Underhil", on: "2026-10-22", by: "Sarah" }],
    tags: { "Ride for Refuge": "2026-10-18" },
    survey: [{ via: "intake", on: "2026-10-19", answers: { topics: ["housing", "neighbourhood"], topicOther: "Food security", ways: ["events", "expertise"], location: "waterloo", time: "few-hours", hopes: "I'd like to meet neighbours who care about housing, and help out at events where I can." } }],
  },
  {
    id: "m9", first: "Bea", last: "Morland", email: "bea.morland@example.org", joinedAt: "2026-10-18", howJoined: "Ride for Refuge",
    tags: { "Ride for Refuge": "2026-10-18" },
    survey: [{ via: "email", email: "welcome", on: "2026-10-20", answers: { topics: ["climate", "homelessness"], ways: ["informed"] }, stoppedAfter: 2 }],
  },
  {
    id: "m10", first: "Xavier", last: "Roy", email: "xavier.roy@example.org", joinedAt: "2026-10-18", howJoined: "Ride for Refuge",
    tags: { "Ride for Refuge": "2026-10-18" }, unsubscribedAt: "2026-11-20",
  },
  {
    id: "m11", first: "Tomas", last: "Rivera", email: "tomas.rivera@example.org", joinedAt: DEMO_TODAY, howJoined: "Added by an admin",
    // Added this morning from a paper intake form: nothing has happened since but joining.
    survey: [{ via: "intake", on: DEMO_TODAY, answers: { topics: ["lived-expertise", "research"], ways: ["campaigns"], location: "cambridge", time: "depends" } }],
  },
  {
    id: "m12", first: "Quinn", last: "Harlow", email: "quinn.harlow@example.org", joinedAt: "2026-08-28", howJoined: "Added by an admin",
    note: { text: "Met at the housing forum. Wants to hear about the tenant workshops before choosing a tier.", updatedAt: "2026-08-28", by: "Suhanya" },
  },
  {
    id: "m13", first: "Priya", last: "Raman", email: "priya.raman@example.org", joinedAt: "2026-11-20", howJoined: "Volunteer open house", source: "l5",
    tiers: [tier("2026-11-20", "supporter")], gifts: true,
    survey: [{ via: "email", email: "welcome", on: "2026-11-22", answers: { topics: ["grassroots", "neighbourhood"] }, stoppedAfter: 1 }],
  },
  {
    id: "m14", first: "Jordan", last: "Lee", email: "jordan.lee@example.org", joinedAt: DEMO_TODAY, howJoined: "Website",
    tiers: [tier(DEMO_TODAY, "friend")],
  },
  {
    id: "m15", first: "Noah", last: "Brandt", email: "noah.brandt@example.org", joinedAt: "2026-11-05", howJoined: "Community lunch",
    paysWithoutTier: 10, method: "cash",
    tags: { "Community lunch regular": "2026-11-05" },
  },
  {
    id: "m16", first: "Rosa", last: "Martin", email: "rosa.martin@example.org", joinedAt: "2026-09-12", howJoined: "Website",
    edited: [{ what: "email", was: "rosa.martin@exmaple.org", on: "2026-09-14", by: "Suhanya" }],
    tiers: [tier("2026-09-12", "supporter")], method: "etransfer",
    note: { text: "Pays by e-transfer each year. Send her receipt by hand.", updatedAt: "2026-09-14", by: "Sarah" },
  },
  {
    id: "m17", first: "Tara", last: "Novak", email: "tara.novak@example.org", joinedAt: "2026-11-23", howJoined: "Referral", referredBy: "m1", referredOn: "2026-11-16",
    tiers: [tier("2026-11-23", "supporter")],
    survey: [{ via: "intake", on: "2026-11-23", answers: { topics: ["housing"], ways: ["events"], location: "kitchener", time: "few-hours", hopes: "I'm a renter and I've seen how fast rents are climbing. I'd like to learn what can be done about it." } }],
  },
  {
    id: "m18", first: "Sam", last: "Whitby", email: "sam.whitby@example.org", joinedAt: "2026-10-28", howJoined: "Referral", referredBy: "m1", referredOn: "2026-10-21",
    tiers: [tier("2026-10-28", "sustainer")],
    tags: { Volunteer: "2026-11-10" },
    survey: [{ via: "intake", on: "2026-10-29", answers: { topics: ["grassroots", "neighbourhood", "housing"], ways: ["events", "campaigns"], location: "waterloo", time: "ongoing" } }],
  },
  {
    id: "m19", first: "Kira", last: "Sandhu", email: "kira.sandhu@example.org", joinedAt: "2025-11-24", howJoined: "Website",
    tiers: [tier("2025-11-24", "champion")], cancelledAt: "2026-11-20", cancelReason: "moving away",
  },
  {
    id: "m20", first: "Amara", last: "Okafor", email: "amara.okafor@example.org", joinedAt: "2026-07-11", howJoined: "Summer block party", source: "l1",
    tiers: [tier("2026-07-11", "supporter")],
    tags: { Newcomer: "2026-07-11" },
    survey: [{ via: "email", email: "three-month", on: "2026-10-10", answers: { topics: ["neighbourhood", "lived-expertise"], ways: ["events"], location: "kitchener", time: "few-hours", hopes: "I'm new to the area and want to get to know it through people doing good work." } }],
  },
  {
    id: "m21", first: "Kofi", last: "Mensah", email: "kofi.mensah@example.org", joinedAt: "2026-07-11", howJoined: "Summer block party", source: "l1",
    tiers: [tier("2026-07-11", "sustainer")],
    tags: { "Tenant organizer": "2026-07-11", Volunteer: "2026-07-20" },
    note: { text: "Organizes his building on Weber St. Happy to speak at the next tenant workshop.", updatedAt: "2026-09-30", by: "Suhanya" },
    survey: [{ via: "email", email: "three-month", on: "2026-10-09", answers: { topics: ["housing", "grassroots", "research"], ways: ["campaigns", "expertise"], location: "kitchener", time: "ongoing", hopes: "A way to turn caring into something practical." } }],
  },
  {
    id: "m22", first: "Lakshmi", last: "Nair", email: "lakshmi.nair@example.org", joinedAt: "2026-09-19", howJoined: "Fall community fair", source: "l2",
    tiers: [tier("2026-09-19", "friend")], gifts: true,
    survey: [
      { via: "email", email: "welcome", on: "2026-09-21", answers: { topics: ["climate", "neighbourhood"], ways: ["informed"], location: "waterloo", time: "quick", hopes: "Short, honest updates. I don't have much time but I want to stay connected." } },
    ],
  },
  {
    id: "m23", first: "Diego", last: "Alvarez", email: "diego.alvarez@example.org", joinedAt: "2025-11-10", howJoined: "Website",
    tiers: [tier("2025-11-10", "friend")],
    renewal: { declined: ["2026-11-10", "2026-11-13"], then: "stopped" },
  },
  {
    id: "m24", first: "Hana", last: "Kim", email: "hana.kim@example.org", joinedAt: "2026-09-19", howJoined: "Fall community fair", source: "l2",
    tiers: [tier("2026-09-19", "supporter"), tier("2026-11-15", "friend")],
    tags: { Student: "2026-09-19" }, surveyOpened: true,
  },
  {
    id: "m25", first: "Wei", last: "Zhang", email: "wei.zhang@example.org", joinedAt: "2026-10-07", howJoined: "Community conversation on housing, tenant rights and eviction prevention: Waterloo Region town hall", source: "l3",
    tiers: [tier("2026-10-07", "supporter")],
    tags: { "Tenant organizer": "2026-10-07" },
    survey: [{ via: "email", email: "welcome", on: "2026-10-09", answers: { topics: ["housing", "homelessness"], ways: ["campaigns"], location: "cambridge", time: "few-hours", hopes: "Meeting other people in Cambridge who are working on this." } }],
  },
  {
    id: "m26", first: "Fatima", last: "Haddad", email: "fatima.haddad@example.org", joinedAt: "2026-10-30", howJoined: "Newcomer welcome night", source: "l4",
    tiers: [tier("2026-10-30", "friend")],
    tags: { Newcomer: "2026-10-30" },
    note: { text: "Arrived from Amman in the spring. Asked about English conversation groups; sent her the library's list.", updatedAt: "2026-11-02", by: "Sarah" },
    survey: [{ via: "email", email: "welcome", on: "2026-11-01", answers: { topics: ["neighbourhood", "housing"], ways: ["events"], frequency: "monthly", location: "kitchener", time: "few-hours", hopes: "Meeting neighbours, practising my English, and learning how things work here." } }],
  },
  {
    id: "m27", first: "Samira", last: "Abdi", email: "samira.abdi@exmaple.org", joinedAt: "2026-11-24", howJoined: "Newcomer welcome night", source: "l4",
    tiers: [tier("2026-11-24", "friend")], bouncedAt: "2026-11-25",
  },
  {
    id: "m28", first: "Maria-Alexandra", last: "Fitzgerald-Montgomery",
    email: "maria-alexandra.fitzgerald-montgomery@kitchener-waterloo-community-foundation.example.org",
    joinedAt: "2024-06-12", howJoined: "Website",
    tiers: [tier("2024-06-12", "supporter", 20)],
    tags: { Volunteer: "2024-07-01", "Community lunch regular": "2024-09-18", Speaker: "2025-03-12", "Faith community": "2025-05-04" },
    address: "1187 Fischer-Hallman Rd, Unit 1204, Kitchener, ON",
    note: {
      text: "Runs the welcome table at the community lunch most months and brings two or three people from her congregation each time. Spoke at the housing forum about her mother's eviction; worth asking again for the speakers' list. Prefers a phone call to email, best before noon.",
      updatedAt: "2026-10-09", by: "Suhanya",
    },
    survey: [
      { via: "intake", on: "2026-09-03", answers: { topics: ["housing", "lived-expertise", "neighbourhood", "arts"], ways: ["events", "expertise"], wayOther: "Introduce SDC to my congregation", location: "kitchener", time: "ongoing", hopes: "I've lived in Kitchener for twenty years and watched the street I grew up on change completely. Neighbours I knew for decades were pushed out when the building sold, and nobody seemed to know where to turn. I'd like SDC to be the place people hear about before it gets to that point: renters' rights workshops in plain language, a phone number that a person answers, and a way for those of us who've been through it to help the next family." } },
    ],
    personal: 1, cap: 45,
  },
  {
    id: "m29", first: "Sarah", last: "Ranco", email: "sarah@waterlooregion.org", joinedAt: "2023-01-15", howJoined: "Existing list",
    tiers: [tier("2023-01-15", "sustainer")],
    tags: { Board: "2023-01-15" },
    cap: 40,
  },
  {
    id: "m30", first: "Chloe", last: "Martin", email: "chloe.martin@example.org", joinedAt: "2026-11-17", howJoined: "Website",
    tiers: [tier("2026-11-17", "champion")],
    survey: [{ via: "email", email: "welcome", on: "2026-11-19", answers: { topics: ["housing", "research", "homelessness"], ways: ["campaigns", "expertise"], frequency: "quarterly", time: "depends", next: "Publish what SDC heard from people and what changed because of it." } }],
  },
  {
    id: "m31", first: "Ben", last: "Tran", email: "ben.tran@example.org", joinedAt: "2025-06-01", howJoined: "Website",
    tiers: [tier("2025-06-01", "sustainer")],
    matched: { of: "2026-06-01", payerEmail: "b.tran.family@example.net", by: "Sarah", on: "2026-06-03" },
    tags: { "Leadership donor": DEMO_TODAY },
    cap: 30,
  },
  {
    id: "m32", first: "Owen", last: "Clark", email: "owen.clark@example.org", joinedAt: "2026-10-27", howJoined: "Website",
    tiers: [tier("2026-10-27", "supporter")], chargeback: { of: "2026-10-27", on: "2026-11-18" },
    tags: { Board: "2026-11-20" }, surveyOpened: true,
  },
  {
    id: "m33", first: "Liam", last: "Walker", email: "liam.walker@example.org", joinedAt: "2026-11-10", howJoined: "Website",
    tiers: [tier("2026-11-10", "champion")], surveyOpened: true,
  },
];

export const castById = (id: string | undefined) => CAST.find((p) => p.id === id);
export const nameOf = (p: Pick<CastPerson, "first" | "last">) => `${p.first} ${p.last}`;

/**
 * Started joining through a signup link and hasn't approved in PayPal yet. As in the real backend
 * (docs/backend/join.md), the join is only recorded once PayPal activates the payment: until then she has a pending
 * subscription in Payments and no membership, so she isn't on People, isn't a join of the link and can't be matched
 * to a payment.
 */
export const PENDING_PAYER = { id: "p-pending", name: "Noor Haddad", email: "noor.haddad@example.org", tierId: "supporter", source: "l6", joinedAt: "2026-11-25" };

/** Someone an admin deleted after they had paid: their payments stay in Payments, with no person behind them. */
export const DELETED_PAYER = { id: "m-deleted", email: "jacob.bauman@example.org", tierId: "supporter", joinedAt: "2025-05-03", pays: 20 };

/** PayPal payments whose payer email isn't on file. */
export const UNMATCHED_PAYMENTS = [
  { id: "unmatched-1", email: "m.tremblay.home@example.net", amount: 25, on: "2026-11-14" },
  { id: "unmatched-2", email: "kitchen.collective@example.com", amount: 10, on: "2026-11-03" },
];

/* ---------- memberships over time ---------- */

/** Their membership periods: [start, end), end null while it runs. */
export function periodsOf(p: CastPerson): { start: string; end: string | null }[] {
  if (p.lapsedAt && p.rejoinedAt) return [{ start: p.joinedAt, end: p.lapsedAt }, { start: p.rejoinedAt, end: p.cancelledAt ?? null }];
  return [{ start: p.joinedAt, end: p.cancelledAt ?? null }];
}

/** Their latest join: the rejoin date for someone who came back. */
export const latestJoin = (p: CastPerson) => p.rejoinedAt ?? p.joinedAt;

export const isMemberOn = (p: CastPerson, date: string) => periodsOf(p).some((x) => x.start <= date && (!x.end || date < x.end));
export const isCancelled = (p: CastPerson) => !!p.cancelledAt && p.cancelledAt <= DEMO_TODAY;

/** Their tier on a date, or undefined. */
export function tierOn(p: CastPerson, date: string) {
  let found: { tierId: string; pays: number } | undefined;
  for (const t of p.tiers ?? []) if (t.on <= date) found = t;
  return found ?? p.tiers?.[0];
}
export const currentTier = (p: CastPerson) => (p.tiers?.length ? p.tiers[p.tiers.length - 1] : undefined);

/** The tags they had on a date. */
export const tagsOn = (p: CastPerson, date: string) => Object.entries(p.tags ?? {}).filter(([, d]) => d <= date).map(([t]) => t);

/* ---------- payments ---------- */

export interface WorldPayment {
  id: string;
  /** PayPal's charge: a gifter's charge is two rows (their own membership and the gift). */
  chargeId: string;
  /** "reversal": a chargeback, the payer's bank took the payment back. Negative, same person and tier, no fee. */
  kind: "payment" | "gift" | "declined" | "reversal";
  personId: string | null;
  tierId: string | null;
  amount: number;
  /** PayPal's fee in dollars; 0 for cash, cheque, e-transfer and declined cards. */
  fee: number;
  date: string;
  method: PayMethod;
  payerEmail: string;
  /** Came in not linked to anyone; an admin matched it to this person later. */
  matched?: { by: string; on: string };
}

/** PayPal's rate for the demo: 2.9% + $0.30. */
export const demoPaypalFee = (amount: number) => Math.round((amount * 0.029 + 0.3) * 100) / 100;

/** One fee per charge, split across its rows in proportion, in whole cents. */
function splitFee(amounts: number[]): number[] {
  const total = amounts.reduce((t, a) => t + a, 0);
  const cents = Math.round(demoPaypalFee(total) * 100);
  const shares = amounts.map((a) => Math.round((cents * a) / total));
  shares[shares.length - 1] = cents - shares.slice(0, -1).reduce((t, c) => t + c, 0);
  return shares.map((c) => c / 100);
}

/** Yearly dates from `start`, before `end` and never after today. */
function anniversaries(start: string, end: string | null): string[] {
  const out: string[] = [];
  for (let k = 0; ; k++) {
    const d = addMonths(start, 12 * k);
    if ((end && d >= end) || d > DEMO_TODAY) break;
    out.push(d);
  }
  return out;
}

function charge(personId: string | null, email: string, date: string, tierId: string | null, amount: number, method: PayMethod, gift: boolean): WorldPayment[] {
  const id = `${personId ?? "x"}-${date}`;
  const amounts = gift ? [amount, amount] : [amount];
  const fees = method === "online" ? splitFee(amounts) : amounts.map(() => 0);
  const rows: WorldPayment[] = [{ id, chargeId: id, kind: "payment", personId, tierId, amount, fee: fees[0], date, method, payerEmail: email }];
  if (gift) rows.push({ id: `${id}-gift`, chargeId: id, kind: "gift", personId, tierId: null, amount, fee: fees[1], date, method, payerEmail: email });
  return rows;
}

function declinedRow(p: CastPerson, date: string, tierId: string | null): WorldPayment {
  const id = `declined-${p.id}-${date}`;
  return { id, chargeId: id, kind: "declined", personId: p.id, tierId, amount: 0, fee: 0, date, method: "online", payerEmail: p.email };
}

/** Everything a person paid (and the cards that were declined), oldest first. */
export function paymentsOf(p: CastPerson): WorldPayment[] {
  const out: WorldPayment[] = [];
  if (!p.tiers?.length && !p.paysWithoutTier) return out;
  const method = p.method ?? "online";
  const dates = periodsOf(p).flatMap((x) => anniversaries(x.start, x.end));
  dates.forEach((d, i) => {
    const t = tierOn(p, d);
    const tierId = t ? t.tierId : null;
    const amount = t ? t.pays : (p.paysWithoutTier ?? 0);
    const last = i === dates.length - 1;
    if (last && p.renewal) {
      for (const at of p.renewal.declined) out.push(declinedRow(p, at, tierId));
      if (p.renewal.then === "paid" && p.renewal.paidOn) out.push(...charge(p.id, p.email, p.renewal.paidOn, tierId, amount, method, !!p.gifts));
      return;
    }
    out.push(...charge(p.id, p.email, d, tierId, amount, method, !!p.gifts));
  });
  if (p.chargeback) {
    const cb = p.chargeback;
    const taken = out.filter((x) => x.date === cb.of && (x.kind === "payment" || x.kind === "gift"));
    const amount = taken.reduce((t, x) => t + x.amount, 0);
    const id = `reversal-${p.id}-${cb.on}`;
    if (amount) out.push({ id, chargeId: id, kind: "reversal", personId: p.id, tierId: taken[0].tierId, amount: -amount, fee: 0, date: cb.on, method, payerEmail: p.email });
  }
  if (p.matched) {
    const m = p.matched;
    for (const x of out) if (x.date === m.of && x.kind !== "declined") Object.assign(x, { payerEmail: m.payerEmail, matched: { by: m.by, on: m.on } });
  }
  return out;
}

/** Every payment row in the world: the cast's, the deleted person's and the unmatched ones. Oldest first. */
export const DEMO_PAYMENTS: WorldPayment[] = [
  ...CAST.flatMap(paymentsOf),
  ...anniversaries(DELETED_PAYER.joinedAt, null).flatMap((d) => charge(DELETED_PAYER.id, DELETED_PAYER.email, d, DELETED_PAYER.tierId, DELETED_PAYER.pays, "online", false)),
  ...UNMATCHED_PAYMENTS.flatMap((u) => charge(null, u.email, u.on, null, u.amount, "online", false).map((r) => ({ ...r, id: u.id, chargeId: u.id }))),
].sort((a, b) => a.date.localeCompare(b.date));

/**
 * Joins and what the people who joined through a link paid, after PayPal fees and chargebacks, in whole dollars.
 * Someone still approving in PayPal (PENDING_PAYER) hasn't joined yet, so isn't counted.
 */
export function linkStats(linkId: string): { joins: number; raised: number } {
  const people = CAST.filter((p) => p.source === linkId);
  const ids = new Set(people.map((p) => p.id));
  const kept = DEMO_PAYMENTS.filter((x) => x.kind !== "declined" && x.personId && ids.has(x.personId)).reduce((t, x) => t + x.amount - x.fee, 0);
  return { joins: people.length, raised: Math.round(kept) };
}

/* ---------- automatic emails and what they sent ---------- */

export interface WorldEmail {
  id: string;
  name: string;
  description: string;
  trigger: "join_any" | "join_ref" | "ref_joins" | "tag";
  tag?: string;
  /** Days after the trigger; 0 is within 24 hours (it goes the next morning). Months count as 30 days. */
  delay: { n: number; unit: "days" | "weeks" | "months" } | null;
  /** `tiers` holds tier ids, and GIFTED_TIER_ID for people who pay for a gifted membership. */
  audience: { only?: string[]; require?: string[]; never?: string[]; tiers?: string[]; joinedAfter?: string };
  mode: "auto" | "review";
  state: "published" | "draft" | "trash";
  wasPublished?: boolean;
  subject: string;
  /** Plain text, one paragraph a line, with [First name] style personalized text. */
  body: string;
}

export const DEMO_EMAILS: WorldEmail[] = [
  {
    id: "welcome", name: "Welcome to SDC", description: "Thanks them for joining and says what to expect from SDC.",
    trigger: "join_any", delay: null, audience: {}, mode: "auto", state: "published",
    subject: "Welcome to SDC, [First name]",
    body: "Hi [First name],\nThank you for joining the Social Development Centre. We're so glad you're here.\nYou'll hear from us about once a month with ways to get involved. If anything is unclear, just reply to this email.\nTell us what matters to you: [Community survey link]\nSuhanya",
  },
  {
    id: "leadership-thanks", name: "Thank-you: leadership donors", description: "A personal thank-you from Suhanya for a gift of $1,000 or more.",
    trigger: "tag", tag: "Leadership donor", delay: null, audience: {}, mode: "review", state: "published",
    subject: "[First name], your support means so much",
    body: "Hi [First name],\nYour generous gift makes our work in Waterloo Region possible. I'd love to thank you in person.\nSuhanya",
  },
  {
    id: "referral-thanks", name: "Referral thank-you", description: "Thanks them for bringing a friend to SDC.",
    trigger: "ref_joins", delay: null, audience: {}, mode: "auto", state: "published",
    subject: "Thank you for bringing [Referred person's first name] to SDC",
    body: "Hi [First name],\n[Referred person's first name] just joined because of you. Thank you for spreading the word.\nSuhanya",
  },
  {
    id: "champion-welcome", name: "Champion welcome", description: "Thanks them for joining at the Champion tier.",
    trigger: "join_any", delay: { n: 7, unit: "days" }, audience: { tiers: ["champion"] }, mode: "review", state: "published",
    subject: "Thank you for joining as a Champion, [First name]",
    body: "Hi [First name],\nJoining SDC as a Champion makes a real difference to our work in Waterloo Region. Thank you.\nI'd love to say hello at our next event.\nSuhanya",
  },
  {
    id: "gift-thanks", name: "Thank-you: gifted memberships", description: "Thanks them for paying for a gifted membership.",
    trigger: "join_any", delay: { n: 7, unit: "days" }, audience: { tiers: [GIFTED_TIER_ID] }, mode: "review", state: "published",
    subject: "Thank you for your gifted membership, [First name]",
    body: "Hi [First name],\nThank you for paying for a gifted membership when you joined. It helps cover free memberships for people from our programs.\nSuhanya",
  },
  {
    id: "one-month", name: "One-month check-in", description: "Asks how their first month went and offers a coffee chat.",
    trigger: "join_any", delay: { n: 30, unit: "days" }, audience: { only: ["Volunteer", "Board"], never: ["Do not contact"] }, mode: "auto", state: "published",
    subject: "One month in, how are things, [First name]?",
    body: "Hi [First name],\nIt's been a month since you joined. How are things going? I'd love to hear what you think so far.\nSuhanya",
  },
  {
    id: "three-month", name: "Three-month check-in", description: "Thanks them for three months and asks what we could do better.",
    trigger: "join_any", delay: { n: 3, unit: "months" }, audience: { never: ["Do not contact"] }, mode: "auto", state: "published",
    subject: "Three months in, [First name]",
    body: "Hi [First name],\nYou've been with SDC for three months now. Thank you for sticking with us. Is there anything we could do better? [Community survey link]\nSuhanya",
  },
  {
    id: "six-month", name: "Six-month check-in", description: "Shares what their membership helped SDC do this year.",
    trigger: "join_any", delay: { n: 6, unit: "months" }, audience: { require: ["Volunteer", "Tenant organizer"] }, mode: "auto", state: "draft",
    subject: "Six months with SDC, [First name]",
    body: "Hi [First name],\nSix months ago you joined SDC. Here's what members like you helped us do this year.\nSuhanya",
  },
  {
    id: "board-welcome", name: "Board welcome", description: "Board meeting dates and the onboarding packet.",
    trigger: "tag", tag: "Board", delay: { n: 7, unit: "days" }, audience: { joinedAfter: "2026-01-01" }, mode: "review", state: "draft", wasPublished: true,
    subject: "Welcome to the board, [First name]",
    body: "Hi [First name],\nWelcome to the board. The meeting dates and onboarding packet are below.\nSuhanya",
  },
  {
    id: "ride-thanks", name: "Ride for Refuge thank-you", description: "Thanks riders and invites them to stay involved.",
    trigger: "tag", tag: "Ride for Refuge", delay: null, audience: {}, mode: "review", state: "trash", wasPublished: true,
    subject: "Thank you for riding, [First name]",
    body: "Hi [First name],\nThank you for riding with us. If you'd like to stay involved, just reply and I'll help.\nSuhanya",
  },
];

/*
 * The Outbox only sends automatic emails: Potluck has no monthly schedule and no one-off emails, so the demo has
 * neither. Monthly updates before June came from the old system and only show in People's history.
 */

export type SendStatus = "sent" | "scheduled" | "review" | "couldnt";

export interface WorldSend {
  id: string;
  emailId: string;
  personId: string;
  date: string;
  status: SendStatus;
  fail?: "admin" | "platform" | "bounce";
  /** For a referral thank-you: who joined. */
  referredId?: string;
}

const DELAY_DAYS = { days: 1, weeks: 7, months: 30 } as const;
/** Days from the trigger to the send: "within 24 hours" goes the next morning. */
export const delayDaysOf = (e: Pick<WorldEmail, "delay">) => (e.delay ? e.delay.n * DELAY_DAYS[e.delay.unit] : 1);

/** Sends that didn't go the usual way. */
const SPECIAL: Record<string, Pick<WorldSend, "status" | "fail">> = {
  "welcome:m27": { status: "couldnt", fail: "bounce" },
  "welcome:m17": { status: "couldnt", fail: "platform" },
  "champion-welcome:m33": { status: "couldnt", fail: "admin" },
  "champion-welcome:m30": { status: "review" },
};

/** Whether an email can reach this person on this day: a member, subscribed, address not bounced. */
function reachable(p: CastPerson, date: string) {
  if (!isMemberOn(p, date)) return false;
  if (p.unsubscribedAt && p.unsubscribedAt <= date) return false;
  if (p.bouncedAt && p.bouncedAt < date) return false;
  return true;
}

function matchesAudience(e: WorldEmail, p: CastPerson, date: string) {
  const tags = tagsOn(p, date);
  const a = e.audience;
  if (a.never?.some((t) => tags.includes(t))) return false;
  if (a.require?.length && !a.require.every((t) => tags.includes(t))) return false;
  if (a.only?.length && !a.only.some((t) => tags.includes(t))) return false;
  // "gifted" works like a tier: someone whose payment by then included a gifted membership.
  const gifted = paymentsOf(p).some((x) => x.kind === "gift" && x.date <= date);
  const onTiers = [tierOn(p, date)?.tierId ?? "", ...(gifted ? [GIFTED_TIER_ID] : [])];
  if (a.tiers?.length && !a.tiers.some((t) => onTiers.includes(t))) return false;
  if (a.joinedAfter && !(latestJoin(p) > a.joinedAfter)) return false;
  return true;
}

const LAST_DAY = addDays(DEMO_TODAY, 30);

function computeSends(): WorldSend[] {
  const out: WorldSend[] = [];
  for (const e of DEMO_EMAILS.filter((x) => x.state === "published")) {
    for (const p of CAST) {
      const triggers: { at: string; referredId?: string }[] =
        e.trigger === "join_any" ? periodsOf(p).map((x) => ({ at: x.start }))
        : e.trigger === "join_ref" ? (p.referredBy ? [{ at: p.joinedAt }] : [])
        : e.trigger === "ref_joins" ? CAST.filter((r) => r.referredBy === p.id).map((r) => ({ at: r.joinedAt, referredId: r.id }))
        : p.tags?.[e.tag ?? ""] ? [{ at: p.tags[e.tag ?? ""] }] : [];
      for (const t of triggers) {
        const date = addDays(t.at, delayDaysOf(e));
        if (date < AUTOMATIC_EMAILS_SINCE || date > LAST_DAY) continue;
        if (!reachable(p, date) || !matchesAudience(e, p, date)) continue;
        const special = SPECIAL[`${e.id}:${p.id}`];
        const status: SendStatus = special?.status ?? (date < DEMO_TODAY ? "sent" : e.mode === "review" ? "review" : "scheduled");
        out.push({ id: `${e.id}:${p.id}:${date}`, emailId: e.id, personId: p.id, date, status, fail: special?.fail, referredId: t.referredId });
      }
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}

/** Every email the Outbox has sent, is sending or is holding, to the cast. People's activity shows the sent ones. */
export const DEMO_SENDS: WorldSend[] = computeSends();

/** An email's subject or body with this person's details in place of the personalized text. */
export function fillText(text: string, p: CastPerson, referred?: CastPerson): string {
  return text
    .replaceAll("[First name]", p.first)
    .replaceAll("[Last name]", p.last)
    .replaceAll("[Full name]", nameOf(p))
    .replaceAll("[Referred person's first name]", referred?.first ?? "a friend");
}

/** The subject and body an automatic email had, by id. */
export function emailText(id: string): { name: string; subject: string; body: string } | undefined {
  return DEMO_EMAILS.find((e) => e.id === id);
}

/* ---------- community survey invites ---------- */

export interface SurveyInvite {
  /** The send that carried the link (a DEMO_SENDS id). */
  id: string;
  emailId: string;
  personId: string;
  /** The day it was sent. */
  date: string;
  /** The version published that day. */
  version: number;
  /** Their 1st, 2nd... invite. */
  nth: number;
  opened: boolean;
}

/** The version published on a day, or 0 before the first. */
export const surveyVersionOn = (date: string) => SURVEY_VERSIONS.filter((v) => v.on <= date).at(-1)?.number ?? 0;

function computeInvites(): SurveyInvite[] {
  const nth = new Map<string, number>();
  return DEMO_SENDS.filter((s) => s.status === "sent" && SURVEY_EMAIL_IDS.includes(s.emailId) && surveyVersionOn(s.date) > 0).map((s) => {
    const p = castById(s.personId);
    const n = (nth.get(s.personId) ?? 0) + 1;
    nth.set(s.personId, n);
    const answered = !!p?.survey?.some((r) => r.via === "email" && r.email === s.emailId);
    return { id: s.id, emailId: s.emailId, personId: s.personId, date: s.date, version: surveyVersionOn(s.date), nth: n, opened: answered || !!p?.surveyOpened };
  });
}

/** Every survey invite the automatic emails sent, oldest first. An email response answers its person's invite from that email. */
export const SURVEY_INVITES: SurveyInvite[] = computeInvites();

/** The invite an email response answers. */
export const surveyInviteFor = (personId: string, emailId: string) => SURVEY_INVITES.find((i) => i.personId === personId && i.emailId === emailId);
