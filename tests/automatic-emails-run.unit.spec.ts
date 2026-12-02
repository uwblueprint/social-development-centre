import { expect, test } from "@playwright/test";
import type { Delivery, Doc } from "@/features/automatic-emails/render";
import { CLAIM_BATCH, RECORD_RETRY_MS, runDailyEmails, type DailyRunDeps, type Files } from "@/features/automatic-emails/run";
import type { OutgoingEmail, SendResult } from "@/features/automatic-emails/sender";

type Result = { data?: unknown; error?: { message: string } | null };
type Call = { fn: string; args?: Record<string, unknown> };

const ORIGIN = "https://potluck.example";
const para = (...content: Doc[]): Doc => ({ type: "paragraph", content });

function delivery(id: string, body: Doc[] = [para({ type: "text", text: "Hi" })], fields: Record<string, string> = {}): Delivery {
  return {
    send_id: id,
    to_email: `${id}@example.com`,
    subject: "Hello",
    subject_doc: { type: "doc", content: [para({ type: "text", text: "Hello" })] },
    body: { type: "doc", content: body },
    fields,
    unsubscribe_token: `unsub-${id}`,
    can_refer: true,
  };
}

/**
 * A stand-in for the database: claim_sends hands out `queue` a batch at a time (each send once), and any rpc can be
 * overridden. Every call is logged in order.
 */
function fakeDb(queue: Delivery[], rpc: Record<string, (args: Record<string, unknown> | undefined, n: number) => Result> = {}, tables: Record<string, Result> = {}) {
  const calls: Call[] = [];
  const counts = new Map<string, number>();
  const pending = [...queue];
  const defaults: Record<string, (args: Record<string, unknown> | undefined) => Result> = {
    start_email_run: () => ({ data: 7 }),
    prepare_due_sends: () => ({ data: queue.length }),
    create_survey_invites: () => ({ data: 0 }),
    claim_sends: (args) => ({ data: pending.splice(0, Number(args?.p_limit)) }),
    record_send_result: () => ({ data: null }),
    finish_email_run: () => ({ data: null }),
    fail_email_run: () => ({ data: null }),
    refresh_outbox_notifications: () => ({ data: null }),
  };
  const client = {
    async rpc(fn: string, args?: Record<string, unknown>) {
      calls.push({ fn, args });
      const n = (counts.get(fn) ?? 0) + 1;
      counts.set(fn, n);
      const r = rpc[fn] ? rpc[fn](args, n) : defaults[fn](args);
      return { data: r.data ?? null, error: r.error ?? null };
    },
    from(table: string) {
      return {
        select() {
          calls.push({ fn: `from:${table}` });
          const r = tables[table] ?? { data: table === "email_fallbacks" ? [] : null };
          const value = { data: r.data ?? null, error: r.error ?? null };
          return { maybeSingle: async () => value, then: (ok: (v: typeof value) => unknown) => Promise.resolve(value).then(ok) };
        },
      };
    },
  };
  return { client: client as unknown as DailyRunDeps["supabase"], calls, called: (fn: string) => calls.filter((c) => c.fn === fn) };
}

function fakeSender(outcome: (email: OutgoingEmail, n: number) => SendResult | Promise<SendResult> = () => ({ ok: true, messageId: "m" })) {
  const sent: OutgoingEmail[] = [];
  return {
    sent,
    sender: {
      async send(email: OutgoingEmail) {
        sent.push(email);
        return outcome(email, sent.length);
      },
    },
  };
}

const noFiles = async (): Promise<Files> => ({ filesFor: async () => [] });

function deps(db: ReturnType<typeof fakeDb>, sender: ReturnType<typeof fakeSender>, extra: Partial<DailyRunDeps> = {}): DailyRunDeps {
  return { supabase: db.client, sender: sender.sender, origin: ORIGIN, forced: false, budgetMs: 50_000, loadFiles: noFiles, sleep: async () => {}, ...extra };
}

const quiet = () => {
  const error = console.error;
  console.error = () => {};
  return () => (console.error = error);
};
let restore: () => void;
test.beforeEach(() => (restore = quiet()));
test.afterEach(() => restore());

test.describe("the daily run's automatic emails", () => {
  test("claims in batches until nothing is left, and records each send on its own", async () => {
    const queue = Array.from({ length: CLAIM_BATCH + 3 }, (_, i) => delivery(`s${i}`));
    const db = fakeDb(queue);
    const mail = fakeSender((_, n) => ({ ok: true, messageId: `msg-${n}` }));
    const result = await runDailyEmails(deps(db, mail));

    expect(result).toMatchObject({ error: null, ready: queue.length, sent: queue.length, failed: 0, held: 0, left: 0 });
    expect(db.called("claim_sends").map((c) => c.args)).toEqual([{ p_limit: CLAIM_BATCH }, { p_limit: CLAIM_BATCH }, { p_limit: CLAIM_BATCH }]);
    expect(mail.sent.map((m) => m.to)).toEqual(queue.map((d) => d.to_email));
    expect(db.called("record_send_result").map((c) => c.args)).toEqual(
      queue.map((d, i) => ({ p_send_id: d.send_id, p_provider_message_id: `msg-${i + 1}`, p_error: null })),
    );
    expect(db.called("finish_email_run")[0].args).toEqual({ p_id: 7, p_ready: queue.length, p_sent: queue.length, p_failed: 0 });
    expect(db.calls.at(-1)?.fn).toBe("refresh_outbox_notifications");
    expect(db.called("email_deliveries")).toHaveLength(0);
  });

  test("a send whose sender throws is recorded as failed, and the run goes on", async () => {
    const db = fakeDb([delivery("a"), delivery("b")]);
    const mail = fakeSender((_, n) => {
      if (n === 1) throw new Error("socket hang up");
      return { ok: true, messageId: "m2" };
    });
    const result = await runDailyEmails(deps(db, mail));
    expect(result).toMatchObject({ error: null, sent: 1, failed: 1 });
    expect(db.called("record_send_result").map((c) => c.args)).toEqual([
      { p_send_id: "a", p_provider_message_id: null, p_error: "socket hang up" },
      { p_send_id: "b", p_provider_message_id: "m2", p_error: null },
    ]);
  });

  test("a send the sender refuses is recorded as failed", async () => {
    const db = fakeDb([delivery("a")]);
    const result = await runDailyEmails(deps(db, fakeSender(() => ({ ok: false, error: "550 no such user" }))));
    expect(result).toMatchObject({ error: null, sent: 0, failed: 1 });
    expect(db.called("record_send_result")[0].args).toEqual({ p_send_id: "a", p_provider_message_id: null, p_error: "550 no such user" });
  });

  test("an attachment that can't be read fails that send without sending it", async () => {
    const db = fakeDb([delivery("a")]);
    const mail = fakeSender();
    const result = await runDailyEmails(
      deps(db, mail, { loadFiles: async () => ({ filesFor: async () => Promise.reject(new Error("Couldn't read attachment x")) }) }),
    );
    expect(mail.sent).toHaveLength(0);
    expect(result).toMatchObject({ sent: 0, failed: 1 });
    expect(db.called("record_send_result")[0].args).toMatchObject({ p_send_id: "a", p_error: "Couldn't read attachment x" });
  });

  test("every batch shares one download cache", async () => {
    const queue = Array.from({ length: CLAIM_BATCH * 2 + 1 }, (_, i) => delivery(`s${i}`));
    const caches: Map<string, Promise<Buffer>>[] = [];
    const db = fakeDb(queue);
    await runDailyEmails(
      deps(db, fakeSender(), {
        loadFiles: async (_, __, downloads) => {
          caches.push(downloads);
          return { filesFor: async () => [] };
        },
      }),
    );
    expect(caches).toHaveLength(3);
    expect(new Set(caches).size).toBe(1);
  });

  test("a survey email without its link is held: not sent and not recorded", async () => {
    const survey = [para({ type: "personalizedText", attrs: { id: "community_survey_link" } })];
    const db = fakeDb([delivery("a", survey), delivery("b")]);
    const mail = fakeSender();
    const result = await runDailyEmails(deps(db, mail));
    expect(result).toMatchObject({ sent: 1, held: 1, left: 1 });
    expect(mail.sent.map((m) => m.to)).toEqual(["b@example.com"]);
    expect(db.called("record_send_result").map((c) => c.args?.p_send_id)).toEqual(["b"]);
  });

  test("stops when the time is up, mid-batch, and claims no more", async () => {
    const queue = Array.from({ length: CLAIM_BATCH * 2 }, (_, i) => delivery(`s${i}`));
    const db = fakeDb(queue);
    let clock = 0;
    const mail = fakeSender(() => {
      clock += 1_000;
      return { ok: true, messageId: "m" };
    });
    const result = await runDailyEmails(deps(db, mail, { budgetMs: 3_500, now: () => clock }));
    expect(result).toMatchObject({ error: null, sent: 4, left: CLAIM_BATCH - 4 });
    expect(db.called("claim_sends")).toHaveLength(1);
    expect(db.called("record_send_result")).toHaveLength(4);
    expect(db.called("finish_email_run")[0].args).toMatchObject({ p_sent: 4, p_failed: 0 });
  });

  test("when the sends can't be claimed, nothing is sent", async () => {
    const db = fakeDb([delivery("a")], { claim_sends: () => ({ error: { message: "function public.claim_sends does not exist" } }) });
    const mail = fakeSender();
    const result = await runDailyEmails(deps(db, mail));
    expect(result.error).toBe("Couldn't load sends");
    expect(mail.sent).toHaveLength(0);
    expect(db.called("record_send_result")).toHaveLength(0);
  });

  test("when prepare_due_sends fails, nothing is claimed or sent", async () => {
    const db = fakeDb([delivery("a")], { prepare_due_sends: () => ({ error: { message: "boom" } }) });
    const mail = fakeSender();
    const result = await runDailyEmails(deps(db, mail));
    expect(result.error).toBe("Couldn't prepare sends");
    expect(db.called("claim_sends")).toHaveLength(0);
    expect(mail.sent).toHaveLength(0);
  });
  test("a recording that fails is tried again, and the run goes on once it works", async () => {
    const db = fakeDb([delivery("a"), delivery("b")], {
      record_send_result: (_, n) => (n <= 2 ? { error: { message: "connection reset" } } : { data: null }),
    });
    const waits: number[] = [];
    const mail = fakeSender((_, n) => ({ ok: true, messageId: `msg-${n}` }));
    const result = await runDailyEmails(deps(db, mail, { sleep: async (ms) => void waits.push(ms) }));
    expect(result).toMatchObject({ error: null, sent: 2, failed: 0 });
    expect(waits).toEqual(RECORD_RETRY_MS.slice(0, 2));
    expect(db.called("record_send_result").map((c) => c.args)).toEqual([
      { p_send_id: "a", p_provider_message_id: "msg-1", p_error: null },
      { p_send_id: "a", p_provider_message_id: "msg-1", p_error: null },
      { p_send_id: "a", p_provider_message_id: "msg-1", p_error: null },
      { p_send_id: "b", p_provider_message_id: "msg-2", p_error: null },
    ]);
    expect(mail.sent).toHaveLength(2);
  });

  test("a recording that throws is tried again too", async () => {
    const db = fakeDb([delivery("a")], {
      record_send_result: (_, n) => {
        if (n === 1) throw new Error("fetch failed");
        return { data: null };
      },
    });
    const result = await runDailyEmails(deps(db, fakeSender()));
    expect(result).toMatchObject({ error: null, sent: 1 });
    expect(db.called("record_send_result")).toHaveLength(2);
  });

  test("a failed send is recorded once, and the run goes on if that fails", async () => {
    const db = fakeDb([delivery("a"), delivery("b")], { record_send_result: (_, n) => (n === 1 ? { error: { message: "timeout" } } : { data: null }) });
    const waits: number[] = [];
    const mail = fakeSender((_, n) => (n === 1 ? { ok: false, error: "421 try later" } : { ok: true, messageId: "m2" }));
    const result = await runDailyEmails(deps(db, mail, { sleep: async (ms) => void waits.push(ms) }));
    expect(result).toMatchObject({ error: null, sent: 1, failed: 1 });
    expect(waits).toEqual([]);
    expect(db.called("record_send_result").map((c) => c.args)).toEqual([
      { p_send_id: "a", p_provider_message_id: null, p_error: "421 try later" },
      { p_send_id: "b", p_provider_message_id: "m2", p_error: null },
    ]);
  });

  test("when recording keeps failing, the run stops sending", async () => {
    const queue = Array.from({ length: CLAIM_BATCH + 2 }, (_, i) => delivery(`s${i}`));
    const db = fakeDb(queue, { record_send_result: (_, n) => (n === 1 ? { data: null } : { error: { message: "database is down" } }) });
    const mail = fakeSender();
    const result = await runDailyEmails(deps(db, mail));
    expect(result).toMatchObject({ error: "Couldn't record sends", sent: 2, failed: 0, left: CLAIM_BATCH - 2 });
    expect(mail.sent.map((m) => m.to)).toEqual(["s0@example.com", "s1@example.com"]);
    expect(db.called("record_send_result")).toHaveLength(1 + 1 + RECORD_RETRY_MS.length);
    expect(db.called("claim_sends")).toHaveLength(1);
  });
});

test.describe("however the daily run ends", () => {
  const stopped = (db: ReturnType<typeof fakeDb>) => {
    expect(db.called("finish_email_run")).toHaveLength(0);
    expect(db.called("fail_email_run")).toHaveLength(1);
    expect(db.calls.at(-1)?.fn).toBe("refresh_outbox_notifications");
    return db.called("fail_email_run")[0].args;
  };

  test("prepare_due_sends failing: recorded as stopped, not finished, and notifications refreshed", async () => {
    const db = fakeDb([delivery("a")], { prepare_due_sends: () => ({ error: { message: "boom" } }) });
    const result = await runDailyEmails(deps(db, fakeSender()));
    expect(result.error).toBe("Couldn't prepare sends");
    expect(stopped(db)).toEqual({ p_id: 7, p_error: "prepare_due_sends failed: boom", p_ready: undefined, p_sent: 0, p_failed: 0 });
  });

  test("the fallbacks failing", async () => {
    const db = fakeDb([delivery("a")], {}, { email_fallbacks: { error: { message: "nope" } } });
    const mail = fakeSender();
    const result = await runDailyEmails(deps(db, mail));
    expect(result.error).toBe("Couldn't load sends");
    expect(mail.sent).toHaveLength(0);
    expect(stopped(db)).toMatchObject({ p_error: "email_fallbacks failed: nope", p_ready: 1 });
  });

  test("the footer failing", async () => {
    const db = fakeDb([delivery("a")], {}, { email_footer: { error: { message: "nope" } } });
    const result = await runDailyEmails(deps(db, fakeSender()));
    expect(result.error).toBe("Couldn't load sends");
    expect(stopped(db)).toMatchObject({ p_error: "email_footer failed: nope" });
  });

  test("claiming failing after some sends went: what went is recorded on the run", async () => {
    const queue = Array.from({ length: CLAIM_BATCH }, (_, i) => delivery(`s${i}`));
    const db = fakeDb(queue, {
      claim_sends: (args, n) => (n === 1 ? { data: queue.slice(0, Number(args?.p_limit)) } : { error: { message: "timeout" } }),
    });
    const result = await runDailyEmails(deps(db, fakeSender()));
    expect(result).toMatchObject({ error: "Couldn't load sends", sent: CLAIM_BATCH });
    expect(stopped(db)).toMatchObject({ p_error: "claim_sends failed: timeout", p_sent: CLAIM_BATCH, p_failed: 0 });
  });

  test("attachments failing to load", async () => {
    const db = fakeDb([delivery("a")]);
    const result = await runDailyEmails(deps(db, fakeSender(), { loadFiles: async () => Promise.reject(new Error("storage down")) }));
    expect(result).toMatchObject({ error: "Couldn't load sends", left: 1 });
    expect(stopped(db)).toMatchObject({ p_error: "loading attachments failed: storage down" });
  });

  test("recording failing for good", async () => {
    const db = fakeDb([delivery("a")], { record_send_result: () => ({ error: { message: "down" } }) });
    const result = await runDailyEmails(deps(db, fakeSender()));
    expect(result.error).toBe("Couldn't record sends");
    expect(stopped(db)).toMatchObject({ p_error: "stopped: record_send_result failed for a", p_sent: 1 });
  });

  test("something throwing", async () => {
    const db = fakeDb([delivery("a")], {
      create_survey_invites: () => {
        throw new Error("unexpected");
      },
    });
    const result = await runDailyEmails(deps(db, fakeSender()));
    expect(result.error).toBe("The run stopped unexpectedly");
    expect(stopped(db)).toMatchObject({ p_error: "unexpected" });
  });

  test("recording the run failing doesn't fail it, and notifications are still refreshed", async () => {
    const db = fakeDb([delivery("a")], { finish_email_run: () => ({ error: { message: "nope" } }) });
    const result = await runDailyEmails(deps(db, fakeSender()));
    expect(result).toMatchObject({ error: null, sent: 1 });
    expect(db.calls.at(-1)?.fn).toBe("refresh_outbox_notifications");
  });

  test("no run row: nothing to finish, notifications still refreshed", async () => {
    const db = fakeDb([delivery("a")], {
      start_email_run: () => ({ error: { message: "nope" } }),
      prepare_due_sends: () => ({ error: { message: "boom" } }),
    });
    await runDailyEmails(deps(db, fakeSender()));
    expect(db.called("finish_email_run")).toHaveLength(0);
    expect(db.called("fail_email_run")).toHaveLength(0);
    expect(db.calls.at(-1)?.fn).toBe("refresh_outbox_notifications");
  });

  test("a run that ends normally is finished, never marked stopped", async () => {
    const db = fakeDb([delivery("a")]);
    await runDailyEmails(deps(db, fakeSender()));
    expect(db.called("fail_email_run")).toHaveLength(0);
    expect(db.called("finish_email_run")[0].args).toEqual({ p_id: 7, p_ready: 1, p_sent: 1, p_failed: 0 });
  });
});

test.describe("whether sending had begun when the run stopped (the route still sends its other emails if so)", () => {
  const begun = async (db: ReturnType<typeof fakeDb>, extra: Partial<DailyRunDeps> = {}) => {
    const result = await runDailyEmails(deps(db, fakeSender(), extra));
    expect(result.error).not.toBeNull();
    return result.begun;
  };

  test("not when prepare, the fallbacks, the footer, the first claim or the first files fail", async () => {
    expect(await begun(fakeDb([delivery("a")], { prepare_due_sends: () => ({ error: { message: "x" } }) }))).toBe(false);
    expect(await begun(fakeDb([delivery("a")], {}, { email_fallbacks: { error: { message: "x" } } }))).toBe(false);
    expect(await begun(fakeDb([delivery("a")], {}, { email_footer: { error: { message: "x" } } }))).toBe(false);
    expect(await begun(fakeDb([delivery("a")], { claim_sends: () => ({ error: { message: "x" } }) }))).toBe(false);
    expect(await begun(fakeDb([delivery("a")]), { loadFiles: async () => Promise.reject(new Error("x")) })).toBe(false);
  });

  test("yes when a later claim fails or recording stops the run", async () => {
    const queue = Array.from({ length: CLAIM_BATCH }, (_, i) => delivery(`s${i}`));
    expect(
      await begun(fakeDb(queue, { claim_sends: (args, n) => (n === 1 ? { data: queue.slice(0, Number(args?.p_limit)) } : { error: { message: "x" } }) })),
    ).toBe(true);
    expect(await begun(fakeDb([delivery("a")], { record_send_result: () => ({ error: { message: "x" } }) }))).toBe(true);
  });

  test("a run that ends normally has begun", async () => {
    const result = await runDailyEmails(deps(fakeDb([delivery("a")]), fakeSender()));
    expect(result).toMatchObject({ error: null, begun: true });
  });
});
