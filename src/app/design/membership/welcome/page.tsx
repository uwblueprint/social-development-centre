import type { Metadata } from "next";
import { withIcons } from "@/features/join-page/JoinContent";
import { getJoinPage } from "@/features/join-page/queries";
import { Welcome } from "./Welcome";

export const metadata: Metadata = { title: "Welcome to SDC" };

/**
 * Where PayPal sends them after paying (the real return URL also carries PayPal's order id).
 * "What happens next" comes from Signup links › Join page (today's copy until published).
 */
export default async function WelcomeDesign({ searchParams }: PageProps<"/design/membership/welcome">) {
  const { plan, gift } = await searchParams;
  const { content, tiers } = await getJoinPage();
  return (
    <Welcome
      planId={typeof plan === "string" ? plan : undefined}
      gift={gift === "1"}
      steps={withIcons(content.steps, 16)}
      tiers={tiers}
    />
  );
}
