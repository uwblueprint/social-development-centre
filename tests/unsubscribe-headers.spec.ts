import { expect, test } from "@playwright/test";
import nodemailer, { type SendMailOptions, type Transporter } from "nodemailer";
import { renderDelivery } from "../src/features/automatic-emails/render";
import { transportSender, unsubscribeHeaders, type OutgoingEmail } from "../src/features/automatic-emails/sender";

/* Unit tests for the one-click unsubscribe headers (RFC 8058) on what the sender sends (no browser). */

const ORIGIN = "https://potluck.example";
const TOKEN = "11111111-1111-4111-8111-111111111111";

async function raw(email: OutgoingEmail) {
  const stream = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: "unix" });
  let message = "";
  const capture = {
    sendMail: async (options: SendMailOptions) => {
      const info = await stream.sendMail(options);
      message = info.message.toString();
      return info;
    },
  } as unknown as Transporter;
  const result = await transportSender(capture, "sdc@example.org").send(email);
  expect(result.ok).toBe(true);
  // Long headers are folded onto a second line; unfold them to compare.
  return message.replace(/\r?\n(?=[ \t])/g, "");
}

test("the headers point at the one-click route, and say mail apps may POST to it", () => {
  expect(unsubscribeHeaders(`${ORIGIN}/unsubscribe/${TOKEN}`)).toEqual({
    "List-Unsubscribe": `<${ORIGIN}/unsubscribe/${TOKEN}/one-click>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  });
  expect(unsubscribeHeaders(undefined)).toBeUndefined();
});

test("an automatic email goes out with them, and its footer link still opens the page", async () => {
  const email = renderDelivery(
    {
      send_id: "s1",
      to_email: "maya@example.com",
      subject: "Hello",
      subject_doc: {},
      body: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Hi" }] }] },
      fields: {},
      unsubscribe_token: TOKEN,
      can_refer: true,
    },
    ORIGIN,
    {},
  );
  const message = await raw(email);
  expect(message).toContain(`List-Unsubscribe: <${ORIGIN}/unsubscribe/${TOKEN}/one-click>`);
  expect(message).toContain("List-Unsubscribe-Post: List-Unsubscribe=One-Click");
  expect(email.html).toContain(`href="${ORIGIN}/unsubscribe/${TOKEN}"`);
  expect(email.html).not.toContain("/one-click");
  expect(email.text).not.toContain("/one-click");
});

test("an email with no unsubscribe link (an admin alert) has neither header", async () => {
  const message = await raw({ to: "admin@example.org", subject: "Alerts", text: "x", html: "<p>x</p>" });
  expect(message).not.toContain("List-Unsubscribe");
});
