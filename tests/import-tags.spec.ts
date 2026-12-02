import { expect, test } from "@playwright/test";
import { tagImported } from "../src/features/members/importTags";

/* Unit tests for the People import's tag step, against a stand-in for the database (no browser). */

const people = [
  { id: "p1", email: "amara@example.org" },
  { id: "p2", email: "bea@example.org" },
];

function fakeDb(refuse: (name: string) => boolean) {
  const tagged: Record<string, string[]> = {};
  const query = {
    select: () => query,
    in: (_: string, emails: string[]) => ({ is: async () => ({ data: people.filter((p) => emails.includes(p.email)), error: null }) }),
  };
  const db = {
    from: () => query,
    rpc: async (fn: string, args: Record<string, unknown>) => {
      if (fn === "create_tag") {
        const name = args.p_name as string;
        return refuse(name) ? { data: null, error: { message: "tags_name_check" } } : { data: `tag:${name}`, error: null };
      }
      const id = args.p_tag_id as string;
      tagged[id] = [...(tagged[id] ?? []), ...(args.p_person_ids as string[])];
      return { data: (args.p_person_ids as string[]).length, error: null };
    },
  };
  return { db: db as unknown as Parameters<typeof tagImported>[0], tagged };
}

test("with nobody new, the people already here get their tags", async () => {
  const { db, tagged } = fakeDb(() => false);
  const ok = await tagImported(db, [
    { email: "Amara@example.org", tags: ["Speaker", "Board"] },
    { email: "bea@example.org", tags: ["speaker"] },
  ]);
  expect(ok).toBe(true);
  expect(tagged).toEqual({ "tag:Speaker": ["p1", "p2"], "tag:Board": ["p1"] });
});

test("a tag the database refuses doesn't stop the others, and the step reports a failure", async () => {
  const long = "x".repeat(61);
  const { db, tagged } = fakeDb((name) => name === long);
  const ok = await tagImported(db, [
    { email: "amara@example.org", tags: ["Board", long, "Speaker"] },
    { email: "bea@example.org", tags: ["Volunteer"] },
  ]);
  expect(ok).toBe(false);
  expect(tagged).toEqual({ "tag:Board": ["p1"], "tag:Speaker": ["p1"], "tag:Volunteer": ["p2"] });
});
