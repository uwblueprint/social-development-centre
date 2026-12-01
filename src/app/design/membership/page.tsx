import type { Metadata } from "next";
import { withIcons } from "@/features/join-page/JoinContent";
import { getJoinPage } from "@/features/join-page/queries";
import { JoinPage } from "./JoinPage";
import { channelFrom } from "./plans";

export const metadata: Metadata = { title: "Join SDC" };

/**
 * Try each entry channel with `?via=referral&ref=<code>`, `?via=event` or `?via=social`.
 * `?paypal=cancelled` is where PayPal's Cancel sends them: the form, with their details kept.
 * The heading, subheading and benefits come from Signup links › Join page (today's copy until published).
 */
export default async function MembershipDesign({ searchParams }: PageProps<"/design/membership">) {
  const { via, ref, paypal } = await searchParams;
  const { content, tiers } = await getJoinPage();
  return (
    <JoinPage
      content={{ heading: content.heading, subheading: content.subheading, benefits: withIcons(content.benefits) }}
      tiers={tiers}
      channel={channelFrom(via)}
      referralCode={typeof ref === "string" ? ref : undefined}
      cancelled={paypal === "cancelled"}
      // On here: the design's Pay goes to a stand-in, so nothing is charged. Keep it off on a real join
      // page until the gift plans exist (see giftEnabled).
      giftEnabled
    />
  );
}
