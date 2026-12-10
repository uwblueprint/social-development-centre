import { expect, test } from "@playwright/test";
import { emailFromRow, type AutomaticEmailRow } from "../src/features/automatic-emails/mapping";
import { tagCatalog, toDesign, toPatch } from "../src/app/admin/automatic-emails/_real";

/* Unit tests for an automatic email's tier conditions between the database and the screen (no browser). */

const FRIEND = "10000000-0000-0000-0000-000000000001";
const CHAMPION = "10000000-0000-0000-0000-000000000002";
const FOUNDER = "10000000-0000-0000-0000-000000000003";
const UNUSED = "10000000-0000-0000-0000-000000000004";
const tiers = [
  { id: FRIEND, name: "Friend", archived: false },
  { id: CHAMPION, name: "Champion", archived: false },
  { id: FOUNDER, name: "Founder", archived: true },
  { id: UNUSED, name: "Patron", archived: true },
];

const row = (conditions: AutomaticEmailRow["conditions"]): AutomaticEmailRow => ({
  id: "e1",
  name: "Welcome",
  description: "",
  state: "draft",
  trigger: "join_any",
  trigger_tag_id: null,
  delay_amount: 0,
  delay_unit: "days",
  send_on: null,
  conditions,
  mode: "auto",
  send_to_unsubscribed: false,
  subject: "Hi",
  subject_doc: {},
  body: {},
  published_at: null,
});
const stored = {
  version: 2,
  rows: ["tier", "not_tier"],
  only: [],
  require: [],
  never: [],
  joined: { op: "any" },
  tiers: [FRIEND, FOUNDER, "gifted"],
  not_tiers: [CHAMPION],
};

test("tier ids read as names and save back as the same ids", () => {
  const email = emailFromRow(row(stored));
  const catalog = tagCatalog([], tiers, [email]);
  const design = toDesign(email, catalog);
  expect(design.audience).toMatchObject({ rows: ["tier", "notTier"], tiers: ["Friend", "Founder", "Gifted membership"], notTiers: ["Champion"] });
  expect(toPatch(design, catalog).conditions).toEqual(stored);
});

test("the pickers offer tiers still offered, archived ones in use, then Gifted membership", () => {
  const catalog = tagCatalog([], tiers, [emailFromRow(row(stored))]);
  expect(catalog.tiers).toEqual(["Friend", "Champion", "Founder", "Gifted membership"]);
  expect(tagCatalog([], tiers, []).tiers).toEqual(["Friend", "Champion", "Gifted membership"]);
});

test("an email saved before tiers reads with none and saves empty lists", () => {
  const email = emailFromRow(row({ version: 2, only: [], never: [], joined: { op: "any" } }));
  const catalog = tagCatalog([], tiers, [email]);
  const design = toDesign(email, catalog);
  expect(design.audience).toMatchObject({ rows: [], tiers: [], notTiers: [] });
  expect(toPatch(design, catalog).conditions).toMatchObject({ rows: [], tiers: [], not_tiers: [] });
});

const OLD_GOLD = "10000000-0000-0000-0000-00000000000a";
const OLDER_GOLD = "10000000-0000-0000-0000-00000000000b";
const NEW_GOLD = "10000000-0000-0000-0000-00000000000c";
const REAL_GIFTED = "10000000-0000-0000-0000-00000000000d";
const golds = [
  { id: NEW_GOLD, name: "Gold", archived: false },
  { id: FRIEND, name: "Friend", archived: false },
  { id: REAL_GIFTED, name: "Gifted membership", archived: false },
  { id: OLD_GOLD, name: "Gold", archived: true },
  { id: OLDER_GOLD, name: "Gold", archived: true },
];
const conditions = (lists: { tiers?: string[]; not_tiers?: string[] }) => ({
  version: 2,
  rows: ["tier", "not_tier"],
  only: [],
  require: [],
  never: [],
  joined: { op: "any" },
  tiers: [],
  not_tiers: [],
  ...lists,
});
const load = (lists: { tiers?: string[]; not_tiers?: string[] }) => {
  const email = emailFromRow(row(conditions(lists)));
  const catalog = tagCatalog([], golds, [email]);
  return { catalog, design: toDesign(email, catalog) };
};

test("an archived tier with an offered tier's name keeps its id on a save", () => {
  const { catalog, design } = load({ tiers: [OLD_GOLD] });
  expect(design.audience.tiers).toEqual(["Gold"]);
  expect(toPatch({ ...design, subject: "Hello" }, catalog).conditions).toEqual(conditions({ tiers: [OLD_GOLD] }));
});

test("two archived tiers with the same name both keep their ids", () => {
  const { catalog, design } = load({ tiers: [OLDER_GOLD, FRIEND, OLD_GOLD] });
  expect(design.audience.tiers).toEqual(["Gold", "Friend"]);
  expect(toPatch(design, catalog).conditions).toEqual(conditions({ tiers: [OLDER_GOLD, FRIEND, OLD_GOLD] }));
});

test("the same name in both lists keeps each list's own id", () => {
  const { catalog, design } = load({ tiers: [OLD_GOLD], not_tiers: [NEW_GOLD] });
  expect(toPatch(design, catalog).conditions).toEqual(conditions({ tiers: [OLD_GOLD], not_tiers: [NEW_GOLD] }));
});

test("a name added in the editor saves as the offered tier", () => {
  const { catalog, design } = load({ tiers: [FRIEND] });
  const edited = { ...design, audience: { ...design.audience, tiers: ["Friend", "Gold"] } };
  expect(toPatch(edited, catalog).conditions).toEqual(conditions({ tiers: [FRIEND, NEW_GOLD] }));
});

test("removing a name drops every id it stood for", () => {
  const { catalog, design } = load({ tiers: [OLD_GOLD, FRIEND, OLDER_GOLD] });
  const edited = { ...design, audience: { ...design.audience, tiers: ["Friend"] } };
  expect(toPatch(edited, catalog).conditions).toEqual(conditions({ tiers: [FRIEND] }));
});

test("a tier named Gifted membership keeps its id; the gifted choice still saves as gifted", () => {
  const real = load({ tiers: [REAL_GIFTED] });
  expect(real.design.audience.tiers).toEqual(["Gifted membership"]);
  expect(toPatch(real.design, real.catalog).conditions).toEqual(conditions({ tiers: [REAL_GIFTED] }));
  const choice = load({ tiers: ["gifted"] });
  expect(toPatch(choice.design, choice.catalog).conditions).toEqual(conditions({ tiers: ["gifted"] }));
  const fresh = load({});
  const edited = { ...fresh.design, audience: { ...fresh.design.audience, tiers: ["Gifted membership"] } };
  expect(toPatch(edited, fresh.catalog).conditions).toEqual(conditions({ tiers: ["gifted"] }));
});

test("moving an archived tier to Exclude keeps its id, and moving it back restores it", () => {
  const { catalog, design } = load({ tiers: [OLD_GOLD] });
  const moved = { ...design, audience: { ...design.audience, tiers: [], notTiers: ["Gold"] } };
  expect(toPatch(moved, catalog).conditions).toEqual(conditions({ not_tiers: [OLD_GOLD] }));
  const back = { ...moved, audience: { ...moved.audience, tiers: ["Gold"], notTiers: [] } };
  expect(toPatch(back, catalog).conditions).toEqual(conditions({ tiers: [OLD_GOLD] }));
});

test("two archived tiers with the same name move together", () => {
  const { catalog, design } = load({ tiers: [FRIEND], not_tiers: [OLDER_GOLD, OLD_GOLD] });
  const moved = { ...design, audience: { ...design.audience, tiers: ["Friend", "Gold"], notTiers: [] } };
  expect(toPatch(moved, catalog).conditions).toEqual(conditions({ tiers: [FRIEND, OLDER_GOLD, OLD_GOLD] }));
});

test("a name in neither loaded list saves as the offered tier in either list", () => {
  const { catalog, design } = load({ tiers: [FRIEND] });
  const excluded = { ...design, audience: { ...design.audience, notTiers: ["Gold", "Gifted membership"] } };
  expect(toPatch(excluded, catalog).conditions).toEqual(conditions({ tiers: [FRIEND], not_tiers: [NEW_GOLD, "gifted"] }));
});
