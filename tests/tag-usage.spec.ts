import { expect, test } from "@playwright/test";
import { emailUsesByTag, type UsageEmail } from "../src/features/tags/usage";

/* Unit tests for which automatic emails use a tag (no browser). delete_tag refuses a tag these say is in use. */

const email = (over: Partial<Omit<UsageEmail, "audience">> & { audience?: Partial<UsageEmail["audience"]> }): UsageEmail => ({
  id: "e1",
  name: "Welcome",
  state: "published",
  startTag: null,
  ...over,
  audience: { rows: [], only: [], require: [], never: [], ...over.audience },
});
const roles = (emails: UsageEmail[]) => Object.fromEntries([...emailUsesByTag(emails)].map(([tag, uses]) => [tag, uses.map((u) => `${u.id}:${u.role}`)]));

test("a list counts whether or not its row is in rows, as delete_tag reads it", () => {
  expect(roles([email({ audience: { rows: [], only: ["a"], require: ["b"], never: ["c"] } })])).toEqual({
    a: ["e1:only"],
    b: ["e1:require"],
    c: ["e1:never"],
  });
  expect(roles([email({ audience: { rows: ["only", "require", "never"], only: ["a"], require: ["b"], never: ["c"] } })])).toEqual({
    a: ["e1:only"],
    b: ["e1:require"],
    c: ["e1:never"],
  });
});

test("the start tag isn't also a condition, and a tag sits in one list only", () => {
  expect(roles([email({ startTag: "a", audience: { only: ["a", "b"], require: ["a", "b", "c"], never: ["a", "c"] } })])).toEqual({
    a: ["e1:starts"],
    b: ["e1:require"],
    c: ["e1:never"],
  });
});

test("trashed emails don't count, and drafts do", () => {
  const uses = emailUsesByTag([
    email({ id: "t", state: "trash", startTag: "a", audience: { only: ["b"] } }),
    email({ id: "d", state: "draft", audience: { only: ["b"] } }),
  ]);
  expect(uses.has("a")).toBe(false);
  expect(uses.get("b")).toEqual([{ id: "d", name: "Welcome", description: undefined, draft: true, role: "only" }]);
});
