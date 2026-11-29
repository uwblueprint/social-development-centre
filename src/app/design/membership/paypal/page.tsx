import type { Metadata } from "next";
import { getJoinPage } from "@/features/join-page/queries";
import { PayPalStandIn } from "./PayPalStandIn";

export const metadata: Metadata = { title: "Checkout (PayPal stand-in)" };

/** Stand-in for PayPal's hosted checkout, so the round trip can be clicked through in the design. */
export default async function PayPalDesign({ searchParams }: PageProps<"/design/membership/paypal">) {
  const { plan, gift, via, ref } = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
  const { tiers } = await getJoinPage();
  return <PayPalStandIn planId={one(plan)} gift={gift === "1"} via={one(via)} referralCode={one(ref)} tiers={tiers} />;
}
