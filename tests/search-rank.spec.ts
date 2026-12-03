import { expect, test } from "@playwright/test";
import { DOC_LIMITS, docIntent, namedBy, namesPlace, normalize, rank, scoreText } from "../src/features/search/rank";

/* Unit tests for the palette's ranking (no browser). */

const people = [
  { label: "Joan Smith", detail: "joan.smith@example.com" },
  { label: "Jo Anderson", detail: "jo@example.com" },
  { label: "Zoë Tremblay", detail: "zoe.t@example.com" },
  { label: "Dan Joseph", detail: "dan@example.com" },
  { label: "Settings", keywords: ["account", "preferences"] },
];
const labels = (query: string) => rank(people, query).map((r) => r.item.label);

test("a whole word beats the start of a name, which beats the start of a later word", () => {
  expect(labels("jo")).toEqual(["Jo Anderson", "Joan Smith", "Dan Joseph"]);
  expect(labels("joan smith")[0]).toBe("Joan Smith");
});

test("case and accents don't matter, and the range still lines up with the original text", () => {
  const [hit] = rank(people, "ZOE");
  expect(hit.item.label).toBe("Zoë Tremblay");
  expect(hit.range).toEqual([0, 3]);
  expect(normalize("Zoë").length).toBe("Zoë".length);
});

test("several words match when each starts a word, in any order", () => {
  expect(labels("jo sm")).toEqual(["Joan Smith"]);
  expect(labels("smith jo")).toEqual(["Joan Smith"]);
  expect(labels("jo xy")).toEqual([]);
});

test("anywhere in a word only counts from three letters", () => {
  expect(scoreText("Anderson", "de").score).toBe(0);
  expect(scoreText("Anderson", "der")).toEqual({ score: 30, range: [2, 5] });
});

test("keywords and details find a result without bolding the label", () => {
  expect(rank(people, "prefer")).toEqual([{ item: people[4], range: null }]);
  expect(rank(people, "zoe.t")[0]).toEqual({ item: people[2], range: null });
});

test("an empty or blank query matches nothing", () => {
  expect(labels("")).toEqual([]);
  expect(labels("   ")).toEqual([]);
});

test("extra spaces are ignored and the limit holds", () => {
  expect(labels("  jo   sm ")).toEqual(["Joan Smith"]);
  expect(rank(people, "o", 2)).toHaveLength(0);
  expect(rank([...Array(10)].map((_, i) => ({ label: `Row ${i}` })), "row", 5)).toHaveLength(5);
});

/* Documentation in the palette: the query decides whether guides show and where. */
test("a name shows people first, a task shows Documentation first", () => {
  const known = { peopleLoaded: true, navMatch: false };
  expect(docIntent("joan", { ...known, peopleMatches: 1 })).toBe("person");
  expect(docIntent("joan smith", { ...known, peopleMatches: 1 })).toBe("person");
  expect(docIntent("joan@example.com", { ...known, peopleMatches: 0 })).toBe("person");
  expect(docIntent("416 555 0199", { ...known, peopleMatches: 0 })).toBe("person");
  expect(docIntent("how do I cancel a membership", { ...known, peopleMatches: 1 })).toBe("task");
  expect(docIntent("refund", { ...known, peopleMatches: 0 })).toBe("task");
  expect(docIntent("AGM", { ...known, peopleMatches: 0 })).toBe("task");
  expect(docIntent("voting list", { ...known, peopleMatches: 0 })).toBe("task");
  expect(docIntent("zzzz", { ...known, peopleMatches: 0 })).toBe("task");
});

test("a page name keeps the page first, and people still loading count as a person", () => {
  expect(docIntent("people", { peopleLoaded: true, peopleMatches: 0, navMatch: true })).toBe("nav");
  expect(docIntent("joan", { peopleLoaded: false, peopleMatches: 0, navMatch: false })).toBe("person");
  expect(DOC_LIMITS.task.max).toBeGreaterThan(DOC_LIMITS.person.max);
  expect(DOC_LIMITS.person.minScore).toBeGreaterThan(DOC_LIMITS.task.minScore);
});

/* The palette's real page, setting and action names. A query that names one keeps it first. */
const PLACES = [
  "People", "Outbox", "Automatic emails", "Tags", "Join page", "Payments", "Community survey", "Signup links", "Admins",
  "Settings", "Documentation", "Email footer", "Theme", "Reply-to address", "Delete account", "Notifications", "Sign out",
];
const intentFor = (q: string, peopleMatches = 0) =>
  docIntent(q, { peopleLoaded: true, peopleMatches, navMatch: namesPlace(q, PLACES) });

test("a page, setting or action name keeps it above the guides", () => {
  for (const q of ["tags", "payments", "survey", "community survey", "notifications", "email footer", "footer", "outbox"]) {
    expect(intentFor(q), q).toBe("nav");
  }
  expect(intentFor("dan petrov", 1)).toBe("person");
});

test("a question or task still puts the guides first", () => {
  for (const q of ["refund", "agm", "cancel", "how do I cancel a membership", "voting list"]) {
    expect(intentFor(q), q).toBe("task");
  }
});

/* A person's name or an email's title, whole or its start, comes before the guides whatever words it holds. */
const NAMES = ["Zzqa Adm Six", "Joan Smith", "Howard Chan"];
const TITLES = ["Zzqa Adm Email One", "Welcome to SDC", "AGM notice"];
const intentWithNames = (q: string, peopleMatches = 0) =>
  docIntent(q, { peopleLoaded: true, peopleMatches, navMatch: namesPlace(q, PLACES), named: namedBy(q, NAMES, TITLES) });

test("a person's full name of three words opens the person, not a guide", () => {
  expect(intentFor("zzqa adm six", 1)).toBe("task");
  expect(intentWithNames("zzqa adm six", 1)).toBe("person");
  expect(intentWithNames("Zzqa  Adm", 1)).toBe("person");
});

test("an automatic email's exact title opens the email, even with a task word in it", () => {
  expect(intentFor("zzqa adm email one")).toBe("task");
  expect(intentWithNames("zzqa adm email one")).toBe("email");
  expect(intentWithNames("welcome to sdc")).toBe("email");
  expect(intentWithNames("welcome")).toBe("email");
  expect(DOC_LIMITS.email).toEqual(DOC_LIMITS.person);
});

test("only the whole name or its start counts, and a person wins a tie", () => {
  expect(namedBy("smith", NAMES, TITLES)).toBeNull();
  expect(namedBy("email one", NAMES, TITLES)).toBeNull();
  expect(namedBy("", NAMES, TITLES)).toBeNull();
  expect(namedBy("zzqa adm", NAMES, TITLES)).toBe("person");
  expect(namedBy("welcome to sdc", ["Welcome"], TITLES)).toBe("email");
});

test("a task that is nobody's name still puts the guides first, and a page name stays first", () => {
  for (const q of ["record a cash payment", "refund", "cancel", "how do I cancel a membership", "voting list", "send an email"]) {
    expect(intentWithNames(q), q).toBe("task");
  }
  expect(intentWithNames("outbox")).toBe("nav");
  expect(intentWithNames("joan@example.com")).toBe("person");
});
