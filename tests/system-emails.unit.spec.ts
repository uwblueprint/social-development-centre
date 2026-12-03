import { expect, test } from "@playwright/test";
import nodemailer, { type SendMailOptions, type Transporter } from "nodemailer";
import { renderAdminInvite } from "../src/features/admins/inviteEmail";
import { transportSender, type OutgoingEmail } from "../src/features/automatic-emails/sender";
import { renderDigest, type Digest, type DigestRow } from "../src/features/notifications/digest";
import { sendAlertEmails } from "../src/features/notifications/sendDigests";

/* "You're now a Potluck admin", the notifications digest and the sender's name (docs/backend/system-emails.md). No browser. */

const ORIGIN = "https://potluck.example";
const NOW = new Date("2026-11-26T15:30:00Z");
const SINCE = "2026-11-25T15:30:00Z";
const OLD = "2026-11-20T15:00:00Z";
const NEW = "2026-11-26T12:00:00Z";

async function fromHeader(email: OutgoingEmail) {
  const stream = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: "unix" });
  let message = "";
  const capture = {
    sendMail: async (options: SendMailOptions) => {
      const info = await stream.sendMail(options);
      message = info.message.toString();
      return info;
    },
  } as unknown as Transporter;
  expect((await transportSender(capture, "sdc@example.org").send(email)).ok).toBe(true);
  return message.match(/^From: (.*)$/m)?.[1];
}

test.describe("sender name", () => {
  test("defaults to Social Development Centre, and an email can name itself", async () => {
    const base = { to: "a@example.org", subject: "x", text: "x", html: "<p>x</p>" };
    expect(await fromHeader(base)).toBe("Social Development Centre <sdc@example.org>");
    expect(await fromHeader({ ...base, fromName: "Potluck" })).toBe("Potluck <sdc@example.org>");
  });
});

test.describe("You're now a Potluck admin", () => {
  const adder = { email: "avery@example.org", firstName: "Avery", fullName: "Avery Quill" };

  test("the spec's copy, from Potluck, with a button to the sign-in page", () => {
    const email = renderAdminInvite("new.admin@example.org", adder, ORIGIN);
    expect(email.to).toBe("new.admin@example.org");
    expect(email.fromName).toBe("Potluck");
    expect(email.subject).toBe("Avery added you to Potluck");
    expect(email.text).toBe(
      "You're now a Potluck admin\n\n" +
        "Avery Quill added you to Potluck, where SDC manages members, emails and payments.\n\n" +
        "Sign in with this email address. We'll send you a link each time, so there's no password to remember.\n\n" +
        `Sign in to Potluck: ${ORIGIN}/login/admin\n`,
    );
    expect(email.html).toContain("You&#39;re now a Potluck admin");
    expect(email.html).toContain("Avery Quill added you to Potluck, where SDC manages members, emails and payments.");
    expect(email.html).toContain(`href="${ORIGIN}/login/admin"`);
    expect(email.html).toContain(">Sign in to Potluck</a>");
    expect(email.html).not.toContain("token");
    expect(email.html).not.toContain("<img");
  });

  test("no first name: the full name; no name at all: their address", () => {
    expect(renderAdminInvite("n@example.org", { ...adder, firstName: null }, ORIGIN).subject).toBe("Avery Quill added you to Potluck");
    const nameless = renderAdminInvite("n@example.org", { email: "avery@example.org", firstName: " ", fullName: null }, ORIGIN);
    expect(nameless.subject).toBe("avery@example.org added you to Potluck");
    expect(nameless.text).toContain("avery@example.org added you to Potluck, where");
  });

  test("names are escaped in the HTML and kept to one line in the subject", () => {
    const email = renderAdminInvite("n@example.org", { email: "x@example.org", firstName: "<b>Al\nex", fullName: `<b>Alex</b> "Q" & co` }, ORIGIN);
    expect(email.subject).toBe("<b>Al ex added you to Potluck");
    expect(email.html).toContain("&lt;b&gt;Alex&lt;/b&gt; &quot;Q&quot; &amp; co added you");
    expect(email.html).not.toContain("<b>");
  });
});

let seq = 0;
function row(type: string, data: unknown, opts: { new?: boolean; at?: string; contact?: DigestRow["contact"] } = {}): DigestRow {
  const isNew = opts.new ?? true;
  return { id: `n${++seq}`, type, data, occurred_at: opts.at ?? (isNew ? NEW : OLD), new: isNew, contact: opts.contact };
}
const person = (name: string, id = name.toLowerCase().replace(/\W+/g, "-")) => ({ id, name });
const digestOf = (...notifications: DigestRow[]): Digest => ({
  person_id: "admin-1",
  email: "admin@example.org",
  first_name: "Robin",
  notifications,
  since: SINCE,
  through: NEW,
});
const render = (...rows: DigestRow[]) => renderDigest(digestOf(...rows), ORIGIN, NOW);
const must = (...rows: DigestRow[]) => {
  const email = render(...rows);
  if (!email) throw new Error("expected an email");
  return email;
};
const joined = (name: string) => row("memberJoins", { person: person(name) });
const bulletsOf = (email: OutgoingEmail) => [...email.text.matchAll(/^- (.*)$/gm)].map((m) => m[1]);

test.describe("notifications digest: when it sends", () => {
  test("nothing new: no email, even with To do still open", () => {
    expect(render()).toBeNull();
    expect(render(row("outboxWaiting", { count: 3 }, { new: false }), row("paymentUnmatched", { amount: 5000, paymentId: "p1" }, { new: false }))).toBeNull();
  });

  test("new rows that can't be read count as nothing new", () => {
    expect(render(row("memberJoins", { nobody: true }), row("outboxWaiting", { count: 2 }, { new: false }))).toBeNull();
  });

  test("from Potluck, to the admin, with the settings link in the footer", () => {
    const email = must(joined("Jordan Lee"));
    expect(email.to).toBe("admin@example.org");
    expect(email.fromName).toBe("Potluck");
    expect(email.html).toContain(`href="${ORIGIN}/admin/settings#alerts"`);
    expect(email.html).toContain(">Change which notifications you get</a>");
    expect(email.text).toContain(`--\nChange which notifications you get: ${ORIGIN}/admin/settings#alerts\n`);
    expect(email.text).not.toMatch(/Hi |Robin/);
  });
});

test.describe("notifications digest: subject and headings", () => {
  test("both sections: things to do, then the first new notification's headline", () => {
    const email = must(
      row("outboxWaiting", { count: 3 }, { new: false }),
      row("paymentUnmatched", { amount: 5000, paymentId: "p1" }, { new: false }),
      row("outboxPastDue", { count: 1 }),
      joined("Jordan Lee"),
      joined("Priya Nair"),
      joined("Sam Patel"),
      joined("Chen Wei"),
    );
    expect(email.subject).toBe("3 things to do · 4 people joined");
    expect(email.text.startsWith("To do for Thursday 26 November\n\n")).toBe(true);
    expect(email.text).toContain("\n\nNew notifications since Wednesday 25 November at 10:30\n\n- 4 people joined: Jordan Lee, Priya Nair, Sam Patel and Chen Wei\n");
    expect(email.html).toContain(">To do for Thursday 26 November</h1>");
    expect(email.html).toContain(">New notifications since Wednesday 25 November at 10:30</h1>");
  });

  test("To do only: just the count, and no New notifications section", () => {
    const one = must(row("outboxFailed", { count: 2 }));
    expect(one.subject).toBe("1 thing to do");
    expect(one.text).not.toContain("New notifications");
    expect(one.html).not.toContain("<ul");
    expect(must(row("outboxFailed", { count: 2 }), row("outboxWaiting", { count: 1 }, { new: false })).subject).toBe("2 things to do");
  });

  test("new only: the line; two joined by ·; more as 'and n more updates'; no To do section", () => {
    const paid = [row("paymentReceived", { person: person("Olivia Grant"), amount: 2500 }), row("paymentReceived", { person: person("Ben Carter"), amount: 5000 })];
    const one = must(...paid);
    expect(one.subject).toBe("2 payments came in, $75 in total");
    expect(one.text).not.toContain("To do");
    expect(one.html).not.toContain("To do");
    expect(must(...paid, row("unsubscribes", { person: person("Mark Ellis") })).subject).toBe(
      "2 payments came in, $75 in total · Mark Ellis unsubscribed from emails",
    );
    expect(
      must(joined("Jordan Lee"), joined("Priya Nair"), ...paid, row("unsubscribes", { person: person("Mark Ellis") })).subject,
    ).toBe("2 people joined and 2 more updates");
  });

  test("a single line with a second sentence uses only the first in the subject", () => {
    expect(must(row("cancels", { person: person("Leah Thompson"), reason: "Moving to Ottawa" })).subject).toBe("Leah Thompson cancelled");
    expect(must(row("paymentDeclined", { person: person("Amara Okafor") })).subject).toBe("Amara Okafor's card was declined");
  });

  test("the since time is the last digest's, in Toronto time, without a leading zero", () => {
    const email = renderDigest({ ...digestOf(joined("Jordan Lee")), since: "2026-11-25T14:05:00Z" }, ORIGIN, NOW)!;
    expect(email.text).toContain("New notifications since Wednesday 25 November at 9:05");
  });
});

test.describe("notifications digest: To do rows", () => {
  const todo = (email: OutgoingEmail) => email.text.split("\n\n--\n")[0].split("\n\nNew notifications")[0].split("\n\n").slice(1);

  test("Outbox rows, 1 and n", () => {
    const cases: [DigestRow, string][] = [
      [row("outboxWaiting", { count: 1 }), `1 email is waiting for review\nIt's due within 2 days.\nReview email: ${ORIGIN}/admin/outbox`],
      [row("outboxWaiting", { count: 3 }), `3 emails are waiting for review\nThe first is due within 2 days.\nReview emails: ${ORIGIN}/admin/outbox`],
      [row("outboxPastDue", { count: 1 }), `1 email missed its send day\nOnce approved, it goes out at 10:30 the next morning.\nReview email: ${ORIGIN}/admin/outbox`],
      [row("outboxPastDue", { count: 4 }), `4 emails missed their send day\nOnce approved, they go out at 10:30 the next morning.\nReview emails: ${ORIGIN}/admin/outbox`],
      [row("outboxFailed", { count: 1 }), `1 email couldn't send\nIt failed 3 times, so it won't be tried again.\nSee email: ${ORIGIN}/admin/outbox?tab=couldnt-send`],
      [row("outboxFailed", { count: 2 }), `2 emails couldn't send\nEach failed 3 times, so they won't be tried again.\nSee emails: ${ORIGIN}/admin/outbox?tab=couldnt-send`],
    ];
    for (const [r, expected] of cases) expect(todo(must(r))).toEqual([expected]);
  });

  test("a day's failures are added up into one row; waiting uses the latest count", () => {
    const email = must(
      row("outboxFailed", { count: 1 }, { new: false, at: "2026-11-20T15:00:00Z" }),
      row("outboxFailed", { count: 2 }),
      row("outboxWaiting", { count: 5 }, { new: false, at: "2026-11-20T15:00:00Z" }),
      row("outboxWaiting", { count: 2 }, { at: "2026-11-26T13:00:00Z" }),
    );
    expect(email.subject).toBe("2 things to do");
    expect(todo(email).map((t) => t.split("\n")[0])).toEqual(["2 emails are waiting for review", "3 emails couldn't send"]);
  });

  test("payments stopped: Email {first name}, or Open payments without an address or a first name", () => {
    const amara = person("Amara Okafor");
    const email = must(
      row("paymentsStopped", { person: amara }, { contact: { email: "amara@example.org", first_name: "Amara" } }),
      row("paymentsStopped", { person: person("Mark Ellis") }, { new: false, contact: { email: "mark@example.org", first_name: null } }),
      row("paymentsStopped", { person: person("Deleted person") }, { new: false }),
      row("paymentsStopped", { person: person("Leah Thompson") }, { new: false, contact: { email: "not an address", first_name: "Leah" } }),
    );
    expect(email.subject).toBe("4 things to do");
    expect(todo(email)).toEqual([
      "Amara Okafor's membership payments stopped\nPayPal stopped them after 2 declined cards.\nEmail Amara: mailto:amara@example.org",
      `Mark Ellis's membership payments stopped\nPayPal stopped them after 2 declined cards.\nOpen payments: ${ORIGIN}/admin/payments?tab=transactions&q=Mark+Ellis`,
      `Deleted person's membership payments stopped\nPayPal stopped them after 2 declined cards.\nOpen payments: ${ORIGIN}/admin/payments?tab=transactions&q=Deleted+person`,
      `Leah Thompson's membership payments stopped\nPayPal stopped them after 2 declined cards.\nOpen payments: ${ORIGIN}/admin/payments?tab=transactions&q=Leah+Thompson`,
    ]);
    expect(email.html).toContain('href="mailto:amara@example.org"');
    expect(email.html).toContain(">Email Amara</a>");
  });

  test("payment not linked: amount, the day it came in, and the payment's link", () => {
    const email = must(row("paymentUnmatched", { amount: 5050, paymentId: "pay-1" }, { at: "2026-11-25T04:30:00Z" }));
    expect(todo(email)).toEqual([
      `A $50.50 payment isn't linked to anyone\nIt came in on 24 November.\nMatch payment: ${ORIGIN}/admin/payments?tab=transactions&payment=pay-1`,
    ]);
  });

  test("To do rows are buttons in a table, To do kinds never appear as bullets", () => {
    const email = must(row("outboxWaiting", { count: 2 }), joined("Jordan Lee"));
    expect(bulletsOf(email)).toEqual(["Jordan Lee joined"]);
    expect(email.html).toMatch(/<td style="[^"]*background:#f3f1f1"><a href="https:\/\/potluck\.example\/admin\/outbox"/);
  });

  test("done notifications never come from the database, and old new-kind rows aren't repeated", () => {
    const email = must(row("unsubscribes", { person: person("Old Person") }, { new: false }), joined("Jordan Lee"));
    expect(bulletsOf(email)).toEqual(["Jordan Lee joined"]);
  });
});

test.describe("notifications digest: New notifications", () => {
  test("joins and referral joins are one bullet", () => {
    expect(bulletsOf(must(row("referralJoins", { person: person("Jordan Lee"), referrer: person("Amara Okafor") })))).toEqual([
      "Jordan Lee joined from Amara Okafor's referral",
    ]);
    expect(bulletsOf(must(joined("Jordan Lee"), row("referralJoins", { person: person("Priya Nair"), referrer: person("Amara Okafor") }), joined("Sam Patel")))).toEqual([
      "3 people joined: Jordan Lee, Priya Nair and Sam Patel",
    ]);
  });

  test("1, 2 to 4, and 5 or more names", () => {
    const names = ["Aisha Mohamed", "Ben Carter", "Chen Wei", "Dana Fox", "Eli Park", "Femi Ade"];
    const many = (type: string, n: number) => names.slice(0, n).map((name) => row(type, { person: person(name) }));
    expect(bulletsOf(must(...many("unsubscribes", 1)))).toEqual(["Aisha Mohamed unsubscribed from emails"]);
    expect(bulletsOf(must(...many("unsubscribes", 2)))).toEqual(["2 people unsubscribed from emails: Aisha Mohamed and Ben Carter"]);
    expect(bulletsOf(must(...many("unsubscribes", 4)))).toEqual([
      "4 people unsubscribed from emails: Aisha Mohamed, Ben Carter, Chen Wei and Dana Fox",
    ]);
    expect(bulletsOf(must(...many("unsubscribes", 5)))).toEqual(["5 people unsubscribed from emails: Aisha Mohamed, Ben Carter and 3 more"]);
    expect(bulletsOf(must(...many("paymentDeclined", 1)))).toEqual(["Aisha Mohamed's card was declined. PayPal will try again."]);
    expect(bulletsOf(must(...many("paymentDeclined", 2)))).toEqual(["2 cards were declined: Aisha Mohamed and Ben Carter. PayPal will try again."]);
    expect(bulletsOf(must(...many("paymentDeclined", 6)))).toEqual(["6 cards were declined: Aisha Mohamed, Ben Carter and 4 more. PayPal will try again."]);
    expect(bulletsOf(must(...many("cancels", 2)))).toEqual(["2 people cancelled: Aisha Mohamed and Ben Carter"]);
    expect(bulletsOf(must(...many("cancels", 5)))).toEqual(["5 people cancelled: Aisha Mohamed, Ben Carter and 3 more"]);
    expect(bulletsOf(must(...many("memberJoins", 6)))).toEqual(["6 people joined: Aisha Mohamed, Ben Carter and 4 more"]);
  });

  test("payments, reversals, cancels and tier changes", () => {
    expect(bulletsOf(must(row("paymentReceived", { person: person("Olivia Grant"), amount: 2500 })))).toEqual(["Olivia Grant paid $25"]);
    const paid = [2500, 5000, 1000, 1550, 2500].map((amount, i) => row("paymentReceived", { person: person(`P${i}`), amount }));
    expect(bulletsOf(must(...paid))).toEqual(["5 payments came in, $125.50 in total"]);
    expect(bulletsOf(must(row("refunds", { person: person("Amara Okafor"), amount: 2500, kind: "reversal" })))).toEqual([
      "Amara Okafor's $25 payment was reversed through PayPal or their bank",
    ]);
    expect(bulletsOf(must(row("refunds", { person: person("Amara Okafor"), amount: 2500, kind: "refund" })))).toEqual(["Amara Okafor's $25 payment was reversed"]);
    expect(
      bulletsOf(must(row("refunds", { person: person("Amara Okafor"), amount: 2500, kind: "reversal" }), row("refunds", { person: person("Mark Ellis"), amount: 2500, kind: "reversal" }))),
    ).toEqual(["2 payments were reversed: Amara Okafor and Mark Ellis"]);
    expect(bulletsOf(must(row("cancels", { person: person("Leah Thompson"), reason: "Moving to Ottawa" })))).toEqual(['Leah Thompson cancelled. Reason: "Moving to Ottawa"']);
    expect(bulletsOf(must(row("cancels", { person: person("Leah Thompson") })))).toEqual(["Leah Thompson cancelled"]);
    expect(bulletsOf(must(row("pausesOrTierChanges", { person: person("Daniel Roy"), change: "tier", tier: "Individual" })))).toEqual([
      "Daniel Roy moved to the Individual tier",
    ]);
    expect(
      bulletsOf(
        must(
          row("pausesOrTierChanges", { person: person("Daniel Roy"), change: "tier", tier: "Individual" }),
          row("pausesOrTierChanges", { person: person("Grace Kim"), change: "tier", tier: "Family" }),
        ),
      ),
    ).toEqual(["2 people changed tier: Daniel Roy and Grace Kim"]);
    expect(render(row("pausesOrTierChanges", { person: person("Daniel Roy"), change: "paused", until: "2027-01-01" }))).toBeNull();
  });

  test("bullets come in the spec's order", () => {
    const email = must(
      row("cancels", { person: person("Leah Thompson") }),
      row("unsubscribes", { person: person("Mark Ellis") }),
      row("refunds", { person: person("Amara Okafor"), amount: 2500, kind: "reversal" }),
      row("paymentDeclined", { person: person("Amara Okafor") }),
      row("paymentReceived", { person: person("Olivia Grant"), amount: 2500 }),
      joined("Jordan Lee"),
    );
    expect(bulletsOf(email).map((b) => b.split(" ").slice(0, 3).join(" "))).toEqual([
      "Jordan Lee joined",
      "Olivia Grant paid",
      "Amara Okafor's card",
      "Amara Okafor's $25",
      "Mark Ellis unsubscribed",
      "Leah Thompson cancelled",
    ]);
  });

  test("names and reasons are escaped in the HTML", () => {
    const email = must(
      row("cancels", { person: person(`<img src=x onerror=alert(1)>`), reason: `</li><script>"x" & 'y'</script>` }),
      row("paymentsStopped", { person: person(`Tom "<b>"`) }, { contact: { email: "tom@example.org", first_name: `<i>Tom</i>` } }),
    );
    expect(email.html).not.toMatch(/<img|<script|<b>|<i>/);
    expect(email.html).toContain("&lt;img src=x onerror=alert(1)&gt; cancelled. Reason: &quot;&lt;/li&gt;&lt;script&gt;&quot;x&quot; &amp; &#39;y&#39;&lt;/script&gt;&quot;");
    expect(email.html).toContain("Tom &quot;&lt;b&gt;&quot;&#39;s membership payments stopped");
    expect(email.html).toContain(">Email &lt;i&gt;Tom&lt;/i&gt;</a>");
  });
});

test.describe("notifications digest: sending", () => {
  const LATER = Date.now() + 60_000;
  function fakes(rows: unknown[], onSend: () => void = () => {}) {
    const rpcs: string[] = [];
    const sent: OutgoingEmail[] = [];
    const events: string[] = [];
    const db = {
      rpc: async (name: string, args?: { p_person_id?: string }) => {
        rpcs.push(name);
        if (name === "record_admin_alert_sent") events.push(`record ${args?.p_person_id}`);
        return name === "admin_alert_digests" ? { data: rows, error: null } : { data: null, error: null };
      },
    } as unknown as Parameters<typeof sendAlertEmails>[0];
    const sender = {
      send: async (email: OutgoingEmail) => {
        sent.push(email);
        events.push(`send ${email.to}`);
        onSend();
        return { ok: true as const, messageId: "m1" };
      },
    };
    return { db, sender, rpcs, sent, events };
  }
  const forAdmin = (n: number) => ({ ...digestOf(joined("Jordan Lee")), person_id: `a${n}`, email: `admin${n}@example.org` });

  test("an old database's digests (no since, no new) are neither sent nor recorded", async () => {
    const old = { person_id: "a1", email: "admin@example.org", first_name: null, through: NEW,
      notifications: [{ id: "n1", type: "memberJoins", data: { person: person("Jordan Lee") }, occurred_at: NEW }] };
    const f = fakes([old]);
    expect(await sendAlertEmails(f.db, f.sender, ORIGIN, LATER)).toEqual({ sent: 0, failed: 0, left: 0 });
    expect(f.sent).toEqual([]);
    expect(f.rpcs).toEqual(["admin_alert_digests"]);
  });

  test("a current digest is sent, then recorded", async () => {
    const f = fakes([digestOf(joined("Jordan Lee"))]);
    expect(await sendAlertEmails(f.db, f.sender, ORIGIN, LATER)).toEqual({ sent: 1, failed: 0, left: 0 });
    expect(f.sent.map((e) => e.subject)).toEqual(["Jordan Lee joined"]);
    expect(f.rpcs).toEqual(["admin_alert_digests", "record_admin_alert_sent"]);
  });

  test("each digest is recorded straight after it is sent, before the next one goes", async () => {
    const f = fakes([forAdmin(1), forAdmin(2)]);
    expect(await sendAlertEmails(f.db, f.sender, ORIGIN, LATER)).toEqual({ sent: 2, failed: 0, left: 0 });
    expect(f.events).toEqual(["send admin1@example.org", "record a1", "send admin2@example.org", "record a2"]);
  });

  test("at the run's deadline no more digests are sent or recorded: the rest wait for the next run", async () => {
    let clock = 1_000;
    const f = fakes([forAdmin(1), forAdmin(2), forAdmin(3)], () => (clock += 30_000));
    const warn = console.warn;
    console.warn = () => {};
    try {
      expect(await sendAlertEmails(f.db, f.sender, ORIGIN, 50_000, () => clock)).toEqual({ sent: 2, failed: 0, left: 1 });
    } finally {
      console.warn = warn;
    }
    expect(f.events).toEqual(["send admin1@example.org", "record a1", "send admin2@example.org", "record a2"]);
  });

  test("a run already out of time sends no digest at all", async () => {
    const f = fakes([forAdmin(1), forAdmin(2)]);
    const warn = console.warn;
    console.warn = () => {};
    try {
      expect(await sendAlertEmails(f.db, f.sender, ORIGIN, 1_000, () => 1_001)).toEqual({ sent: 0, failed: 0, left: 2 });
    } finally {
      console.warn = warn;
    }
    expect(f.events).toEqual([]);
  });

  test("a digest that fails to send is not recorded, and the next admin still gets theirs", async () => {
    const f = fakes([forAdmin(1), forAdmin(2)]);
    let n = 0;
    const sender = { send: async (email: OutgoingEmail) => (++n === 1 ? { ok: false as const, error: "smtp down" } : f.sender.send(email)) };
    const error = console.error;
    console.error = () => {};
    try {
      expect(await sendAlertEmails(f.db, sender, ORIGIN, LATER)).toEqual({ sent: 1, failed: 1, left: 0 });
    } finally {
      console.error = error;
    }
    expect(f.events).toEqual(["send admin2@example.org", "record a2"]);
  });
});
