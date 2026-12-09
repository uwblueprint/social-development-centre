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
