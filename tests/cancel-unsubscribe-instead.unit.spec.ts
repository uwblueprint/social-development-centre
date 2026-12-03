import "./db/serverOnly";
import { expect, test } from "@playwright/test";
import { createRequire } from "node:module";
import type { unsubscribeInstead as UnsubscribeInstead } from "../src/features/unsubscribe/actions";

/*
 * Unit tests (no browser, no database): "Unsubscribe from emails" on the cancel page saves the answer that
 * led to it ("I get too many emails" is 'too-many', as on the unsubscribe page), and never fails over it.
 */

const load = createRequire(__filename);
const TOKEN = "11111111-1111-4111-8111-111111111111";
const serverPath = load.resolve("../src/lib/supabase/server");
const actionsPath = load.resolve("../src/features/unsubscribe/actions");

type Reply = { data: unknown; error: { message: string } | null } | "throws";
let calls: [string, Record<string, unknown>][] = [];
let replies: Record<string, Reply> = {};
let unsubscribeInstead: typeof UnsubscribeInstead;
const quiet = console.error;

test.beforeAll(() => {
  console.error = () => {};
  delete load.cache[actionsPath];
  load.cache[serverPath] = {
    id: serverPath,
    filename: serverPath,
    loaded: true,
    exports: {
      createClient: async () => ({
        rpc: async (fn: string, args: Record<string, unknown>) => {
          calls.push([fn, args]);
          const reply = replies[fn];
          if (reply === "throws") throw new TypeError("fetch failed");
          return reply;
        },
      }),
    },
  } as unknown as NodeJS.Module;
  ({ unsubscribeInstead } = load("../src/features/unsubscribe/actions") as { unsubscribeInstead: typeof UnsubscribeInstead });
});
test.afterAll(() => {
  console.error = quiet;
  delete load.cache[serverPath];
  delete load.cache[actionsPath];
});
test.beforeEach(() => {
  calls = [];
});

test("unsubscribes, then saves 'too-many' as the reason", async () => {
  replies = { unsubscribe_by_token: { data: "Dan", error: null }, give_unsubscribe_reason: { data: true, error: null } };
  expect(await unsubscribeInstead(TOKEN)).toEqual({ status: "success" });
  expect(calls).toEqual([
    ["unsubscribe_by_token", { p_token: TOKEN }],
    ["give_unsubscribe_reason", { p_token: TOKEN, p_reason: "too-many" }],
  ]);
});

test("still succeeds when the reason can't be saved", async () => {
  replies = { unsubscribe_by_token: { data: "Dan", error: null }, give_unsubscribe_reason: { data: null, error: { message: "nope" } } };
  expect(await unsubscribeInstead(TOKEN)).toEqual({ status: "success" });
  replies = { unsubscribe_by_token: { data: "Dan", error: null }, give_unsubscribe_reason: "throws" };
  expect(await unsubscribeInstead(TOKEN)).toEqual({ status: "success" });
});

test("saves no reason when the unsubscribe failed or the link isn't anyone's", async () => {
  replies = { unsubscribe_by_token: { data: null, error: { message: "down" } } };
  expect((await unsubscribeInstead(TOKEN)).status).toBe("error");
  replies = { unsubscribe_by_token: { data: null, error: null } };
  expect(await unsubscribeInstead(TOKEN)).toEqual({ status: "error", data: { brokenLink: true } });
  expect(calls.map(([fn]) => fn)).toEqual(["unsubscribe_by_token", "unsubscribe_by_token"]);
});
