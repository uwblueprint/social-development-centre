import "./db/serverOnly";
import { expect, test } from "@playwright/test";
import { renderCancellationEmail } from "../src/features/cancel-membership/email";
import { defaultFooterDoc, type FooterDoc } from "../src/features/email-footer/doc";
import { renderInvite } from "../src/features/referrals/invites";

/* Unit tests (no browser): emails to people who aren't members never say they're members, with either footer. */

const ORIGIN = "https://potluck.example";
const TOKEN = "11111111-1111-4111-8111-111111111111";

const launchFooter: FooterDoc = {
  type: "doc",
  content: [
    { type: "paragraph", content: [{ type: "text", text: "You are receiving this email because you are an SDC member." }] },
    {
      type: "paragraph",
      content: [
        { type: "footerLink", attrs: { kind: "unsubscribe" } },
        { type: "text", text: " · " },
        { type: "footerLink", attrs: { kind: "cancel" } },
        { type: "text", text: " · " },
        { type: "footerLink", attrs: { kind: "refer", label: "Invite a friend" } },
      ],
    },
  ],
};

const memberLine = /(You(&#39;|')re getting this|You are receiving this email) because you(&#39;|'| are)(re)? an SDC member/;

const footers: [string, FooterDoc][] = [
  ["the default footer", defaultFooterDoc()],
  ["the launch footer", launchFooter],
];

for (const [name, footer] of footers) {
  test(`${name}: the cancellation email doesn't say they're a member`, () => {
    const mail = renderCancellationEmail(
      { cancellation_id: "c1", to_email: "maya@example.com", first_name: "Maya", unsubscribe_token: TOKEN, unsubscribed: false },
      ORIGIN,
      footer,
    );
    for (const part of [mail.text, mail.html]) {
      expect(part).not.toMatch(memberLine);
      expect(part).toContain(`${ORIGIN}/unsubscribe/${TOKEN}`);
      expect(part).not.toContain("/refer/");
      expect(part).not.toContain("/cancel/");
    }
  });

  test(`${name}: the referral invite doesn't say they're a member`, () => {
    const mail = renderInvite(
      { referral_id: "r1", invite_token: TOKEN, friend_email: "priya@example.com", referrer_first_name: "Daniel", referrer_name: "Daniel Osei" },
      ORIGIN,
      footer,
    );
    for (const part of [mail.text, mail.html]) {
      expect(part).not.toMatch(memberLine);
      expect(part).toMatch(/because Daniel invited you/);
      expect(part).toContain(`${ORIGIN}/unsubscribe/${TOKEN}`);
      expect(part).not.toContain("/refer/");
      expect(part).not.toContain("/cancel/");
    }
  });
}

test("the default footer keeps SDC's name and address for non-members", () => {
  const mail = renderCancellationEmail(
    { cancellation_id: "c1", to_email: "maya@example.com", first_name: "Maya", unsubscribe_token: TOKEN, unsubscribed: false },
    ORIGIN,
    defaultFooterDoc(),
  );
  for (const part of [mail.text, mail.html]) {
    expect(part).toContain("Social Development Centre Waterloo Region");
    expect(part).toContain("Mailing address to come · suhanya@waterlooregion.org");
  }
});
