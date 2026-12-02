import { expect, test } from "@playwright/test";
import { renderDelivery, type Delivery } from "../src/features/automatic-emails/render";
import { defaultFooterDoc } from "../src/features/email-footer/doc";

/* Unit tests for the footer under an automatic email (no browser). */

const ORIGIN = "https://potluck.example";
const TOKEN = "11111111-1111-4111-8111-111111111111";
const delivery = (canRefer: boolean): Delivery => ({
  send_id: "s1",
  to_email: "maya@example.com",
  subject: "Hello",
  subject_doc: {},
  body: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Hi" }] }] },
  fields: {},
  unsubscribe_token: TOKEN,
  can_refer: canRefer,
});
const memberLine = /You(&#39;|')re getting this because you(&#39;|')re an SDC member\./;

test("a member gets the member footer", () => {
  const mail = renderDelivery(delivery(true), ORIGIN, {}, defaultFooterDoc());
  for (const part of [mail.text, mail.html]) {
    expect(part).toMatch(memberLine);
    expect(part).toContain(`${ORIGIN}/unsubscribe/${TOKEN}`);
    expect(part).toContain(`${ORIGIN}/refer/${TOKEN}`);
    expect(part).toContain(`${ORIGIN}/cancel/${TOKEN}`);
  }
});

test("someone who isn't a member gets it without the member line, keeping unsubscribe and SDC's address", () => {
  const mail = renderDelivery(delivery(false), ORIGIN, {}, defaultFooterDoc());
  for (const part of [mail.text, mail.html]) {
    expect(part).not.toMatch(memberLine);
    expect(part).toContain(`${ORIGIN}/unsubscribe/${TOKEN}`);
    expect(part).toContain("Social Development Centre Waterloo Region");
    expect(part).toContain("suhanya@waterlooregion.org");
    expect(part).not.toContain("/refer/");
    expect(part).not.toContain("/cancel/");
  }
});
