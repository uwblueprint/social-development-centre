import { expect, test } from "@playwright/test";
import nodemailer, { type SendMailOptions, type Transporter } from "nodemailer";
import type { Doc } from "@/features/automatic-emails/render";
import { REPLY_TO } from "@/features/automatic-emails/footer";
import { savedReplyTo } from "@/features/automatic-emails/replyTo";
import { transportSender, type OutgoingEmail, type SendResult } from "@/features/automatic-emails/sender";
import { sendTestEmail, type TestSendDeps } from "@/features/automatic-emails/testSend";

/* "Send test to my inbox" (sendTestEmail) and the saved reply-to, with a stand-in database and sender. No browser. */

const ORIGIN = "https://potluck.example";
const ADMIN = "admin@example.org";
const EMAIL_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PERSON_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const PERSON_TOKEN = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

const para = (...content: Doc[]): Doc => ({ type: "paragraph", content });
const text = (t: string): Doc => ({ type: "text", text: t });
const field = (id: string): Doc => ({ type: "personalizedText", attrs: { id } });

type Row = Record<string, unknown> | null;
type Call = { kind: string; table?: string; fn?: string };

const defaultEmail = {
  subject: "Hello",
  subject_doc: { type: "doc", content: [para(text("Hello "), field("first_name"))] },
  body: { type: "doc", content: [para(text("Hi "), field("first_name"), text(", "), field("community_survey_link"))] },
  trigger: "join_any",
};
const person = {
  first_name: "Priya",
  last_name: "Nair",
  full_name: "Priya Nair",
  email: "priya@example.org",
  unsubscribe_token: PERSON_TOKEN,
  memberships: { joined_at: "2026-03-04T15:00:00Z" },
};

/** A stand-in for the admin's database access: what each table and the limit return, and every call made. */
function fakeDb(opts: { email?: Row; person?: Row; allowed?: boolean; limitError?: string; footer?: Row; fallbacks?: { field: string; value: string }[] } = {}) {
  const calls: Call[] = [];
  const rows: Record<string, Row> = {
    automatic_emails: opts.email === undefined ? defaultEmail : opts.email,
    people: opts.person === undefined ? person : opts.person,
    email_footer: opts.footer ?? null,
  };
  const write = (table: string, kind: string) => () => {
    calls.push({ kind, table });
    throw new Error(`unexpected ${kind} on ${table}`);
  };
  const client = {
    from(table: string) {
      return {
        select() {
          calls.push({ kind: "select", table });
          const one = { data: rows[table] ?? null, error: null };
          const many = { data: table === "email_fallbacks" ? (opts.fallbacks ?? []) : [], error: null };
          const chain = {
            eq: () => chain,
            maybeSingle: async () => one,
            then: (ok: (v: typeof many) => unknown) => Promise.resolve(many).then(ok),
          };
          return chain;
        },
        insert: write(table, "insert"),
        update: write(table, "update"),
        upsert: write(table, "upsert"),
        delete: write(table, "delete"),
      };
    },
    async rpc(fn: string) {
      calls.push({ kind: "rpc", fn });
      if (fn === "automatic_email_test_allowed") {
        return opts.limitError ? { data: null, error: { message: opts.limitError } } : { data: opts.allowed ?? true, error: null };
      }
      throw new Error(`unexpected rpc ${fn}`);
    },
  };
  return { client: client as unknown as TestSendDeps["supabase"], calls };
}

function fakeSender(outcome: () => SendResult = () => ({ ok: true, messageId: "m1" })) {
  const sent: OutgoingEmail[] = [];
  return { sent, sender: { send: async (email: OutgoingEmail) => (sent.push(email), outcome()) } };
}

const noFiles = async () => [];

function deps(db: ReturnType<typeof fakeDb>, sender: ReturnType<typeof fakeSender>, extra: Partial<TestSendDeps> = {}): TestSendDeps {
  return {
    supabase: db.client,
    sender: sender.sender,
    origin: ORIGIN,
    to: ADMIN,
    emailId: EMAIL_ID,
    personId: null,
    loadFiles: noFiles,
    now: () => new Date("2026-12-02T17:00:00Z"),
    ...extra,
  };
}

/** The message as it leaves through SMTP: every header and the body. */
async function raw(email: OutgoingEmail, replyTo?: string) {
  const stream = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: "unix" });
  let message = "";
  const capture = {
    sendMail: async (options: SendMailOptions) => {
      const info = await stream.sendMail(options);
      message = info.message.toString();
      return info;
    },
  } as unknown as Transporter;
  expect((await transportSender(capture, "sdc@example.org", replyTo).send(email)).ok).toBe(true);
  return message.replace(/\r?\n(?=[ \t])/g, "");
}

const quiet = () => {
  const error = console.error;
  console.error = () => {};
  return () => (console.error = error);
};
let restore: () => void;
test.beforeEach(() => (restore = quiet()));
test.afterEach(() => restore());

test.describe("send test to my inbox", () => {
  test("goes to the signed-in admin alone, subject marked [Test], with no unsubscribe header", async () => {
    const db = fakeDb();
    const out = fakeSender();
    expect(await sendTestEmail(deps(db, out))).toBe("sent");
    expect(out.sent).toHaveLength(1);
    const [email] = out.sent;
    expect(email.to).toBe(ADMIN);
    expect(email.subject).toBe("[Test] Hello Maya");
    expect(email.unsubscribeUrl).toBeUndefined();

    const message = await raw(email);
    expect(message).toMatch(/^To: admin@example\.org$/m);
    expect(message).not.toMatch(/^(Cc|Bcc):/im);
    expect(message).not.toMatch(/List-Unsubscribe/i);
    expect(message).toMatch(/^Subject: \[Test\] Hello Maya$/m);
  });

  test("every link that acts on someone goes nowhere: unsubscribe, refer, cancel and the survey", async () => {
    const out = fakeSender();
    expect(await sendTestEmail(deps(fakeDb(), out, { personId: PERSON_ID }))).toBe("sent");
    const [email] = out.sent;
    for (const body of [email.html, email.text]) {
      expect(body).toContain(`${ORIGIN}/unsubscribe/test`);
      expect(body).toContain(`${ORIGIN}/refer/test`);
      expect(body).toContain(`${ORIGIN}/cancel/test`);
      expect(body).toContain(`${ORIGIN}/survey/test`);
      expect(body).not.toContain(PERSON_TOKEN);
      expect(body).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
    }
  });

  test("writes nothing but the limit: no send, no occurrence, no result", async () => {
    const db = fakeDb();
    expect(await sendTestEmail(deps(db, fakeSender(), { personId: PERSON_ID }))).toBe("sent");
    expect(db.calls.filter((c) => c.kind !== "select")).toEqual([{ kind: "rpc", fn: "automatic_email_test_allowed" }]);
    expect(db.calls.map((c) => c.table).filter(Boolean)).toEqual(["automatic_emails", "people", "email_fallbacks", "email_footer"]);
  });

  test("the sample member's details, as the preview shows them", async () => {
    const out = fakeSender();
    await sendTestEmail(deps(fakeDb({ email: { ...defaultEmail, body: { type: "doc", content: [para(field("full_name"), text(" "), field("join_date"), text(" "), field("referrer_first_name"))] } } }), out));
    expect(out.sent[0].text).toContain("Maya Chen December 2, 2026 Daniel");
  });

  test("a person's own details, with backup text where they have none", async () => {
    const out = fakeSender();
    const body = { type: "doc", content: [para(field("first_name"), text("|"), field("last_name"), text("|"), field("email"), text("|"), field("join_date"))] };
    await sendTestEmail(deps(fakeDb({ email: { ...defaultEmail, body }, person: { ...person, first_name: "", memberships: null } }), out, { personId: PERSON_ID }));
    expect(out.sent[0].text).toContain("there|Nair|priya@example.org|");
    expect(out.sent[0].to).toBe(ADMIN);
  });

  test("someone without a membership, or the sample on a cancellation email, gets no refer or cancel link", async () => {
    const a = fakeSender();
    await sendTestEmail(deps(fakeDb({ person: { ...person, memberships: null } }), a, { personId: PERSON_ID }));
    const b = fakeSender();
    await sendTestEmail(deps(fakeDb({ email: { ...defaultEmail, trigger: "cancelled" } }), b));
    for (const email of [a.sent[0], b.sent[0]]) {
      expect(email.html).toContain(`${ORIGIN}/unsubscribe/test`);
      expect(email.html).not.toContain("/refer/");
      expect(email.html).not.toContain("/cancel/");
    }
  });

  test("member details are escaped, never read as HTML", async () => {
    const out = fakeSender();
    await sendTestEmail(deps(fakeDb({ person: { ...person, first_name: '<img src=x onerror="alert(1)">' } }), out, { personId: PERSON_ID }));
    expect(out.sent[0].html).not.toContain("<img src=x");
    expect(out.sent[0].html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
  });

  test("a draft with no subject or message still sends, marked as having no subject", async () => {
    const out = fakeSender();
    expect(await sendTestEmail(deps(fakeDb({ email: { subject: "", subject_doc: {}, body: {}, trigger: "join_any" } }), out))).toBe("sent");
    expect(out.sent[0].subject).toBe("[Test] (No subject yet)");
    expect(out.sent[0].text).toContain(`${ORIGIN}/unsubscribe/test`);
  });

  test("the subject stays on one line", async () => {
    const out = fakeSender();
    await sendTestEmail(deps(fakeDb({ email: { ...defaultEmail, subject_doc: {}, subject: "Hi\r\nBcc: someone@example.org" } }), out));
    expect(out.sent[0].subject).toBe("[Test] Hi Bcc: someone@example.org");
    expect(await raw(out.sent[0])).not.toMatch(/^Bcc:/im);
  });

  test("carries the email's attachments; a file that can't be read sends nothing and isn't counted", async () => {
    const file = { filename: "flyer.pdf", content: Buffer.from("pdf"), contentType: "application/pdf" };
    const ok = fakeSender();
    await sendTestEmail(deps(fakeDb(), ok, { loadFiles: async () => [file] }));
    expect(ok.sent[0].attachments).toEqual([file]);

    const db = fakeDb();
    const broken = fakeSender();
    const result = await sendTestEmail(deps(db, broken, { loadFiles: async () => Promise.reject(new Error("gone")) }));
    expect(result).toBe("failed");
    expect(broken.sent).toHaveLength(0);
    expect(db.calls.some((c) => c.fn === "automatic_email_test_allowed")).toBe(false);
  });

  test("ten an hour: past the limit nothing is sent", async () => {
    const out = fakeSender();
    expect(await sendTestEmail(deps(fakeDb({ allowed: false }), out))).toBe("limit");
    expect(out.sent).toHaveLength(0);
    const err = fakeSender();
    expect(await sendTestEmail(deps(fakeDb({ limitError: "down" }), err))).toBe("failed");
    expect(err.sent).toHaveLength(0);
  });

  test("an email or person that isn't there sends nothing and isn't counted", async () => {
    for (const db of [fakeDb({ email: null }), fakeDb({ person: null })]) {
      const out = fakeSender();
      expect(await sendTestEmail(deps(db, out, { personId: PERSON_ID }))).toBe("not_found");
      expect(out.sent).toHaveLength(0);
      expect(db.calls.some((c) => c.kind === "rpc")).toBe(false);
    }
  });

  test("only logged (outside production, not on the allowlist) is not reported as sent", async () => {
    expect(await sendTestEmail(deps(fakeDb(), fakeSender(() => ({ ok: true, messageId: "log:1" }))))).toBe("logged");
  });

  test("a send that fails, or throws, is a failure", async () => {
    expect(await sendTestEmail(deps(fakeDb(), fakeSender(() => ({ ok: false, error: "smtp down" }))))).toBe("failed");
    const throwing = { send: async () => Promise.reject(new Error("boom")) };
    expect(await sendTestEmail({ ...deps(fakeDb(), fakeSender()), sender: throwing })).toBe("failed");
  });
});

test.describe("reply-to", () => {
  function secret(result: { data?: { reply_to: string | null } | null; error?: { message: string } | null } | "throw") {
    const client = {
      from(table: string) {
        expect(table).toBe("app_settings");
        return {
          select: () => ({
            maybeSingle: async () => {
              if (result === "throw") throw new Error("network");
              return { data: result.data ?? null, error: result.error ?? null };
            },
          }),
        };
      },
    };
    return { client: client as unknown as Parameters<typeof savedReplyTo>[0] };
  }

  test("the saved address, or the default when there's none, it fails, or there's no secret key", async () => {
    expect(await savedReplyTo(secret({ data: { reply_to: "replies@example.org" } }).client)).toBe("replies@example.org");
    expect(await savedReplyTo(secret({ data: null }).client)).toBe(REPLY_TO);
    expect(await savedReplyTo(secret({ data: { reply_to: null } }).client)).toBe(REPLY_TO);
    expect(await savedReplyTo(secret({ error: { message: "relation does not exist" } }).client)).toBe(REPLY_TO);
    expect(await savedReplyTo(secret("throw").client)).toBe(REPLY_TO);
    expect(await savedReplyTo(null)).toBe(REPLY_TO);
  });

  test("the sender puts it on every email, with the default when it's given none", async () => {
    const email = { to: "a@example.org", subject: "x", text: "x", html: "<p>x</p>" };
    expect(await raw(email, "replies@example.org")).toMatch(/^Reply-To: replies@example\.org$/m);
    expect(await raw(email)).toMatch(new RegExp(`^Reply-To: ${REPLY_TO.replace(/\./g, "\\.")}$`, "m"));
  });

  test("a test send replies to what it was given", async () => {
    const out = fakeSender();
    await sendTestEmail(deps(fakeDb(), out));
    expect(await raw(out.sent[0], "replies@example.org")).toMatch(/^Reply-To: replies@example\.org$/m);
  });
});
