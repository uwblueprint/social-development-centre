import { redirect } from "next/navigation";
import { styled } from "next-yak";
import { Welcome } from "@/app/design/membership/welcome/Welcome";
import { loadJoined } from "@/features/join/complete";
import { withIcons } from "@/features/join-page/JoinContent";
import { getJoinPage } from "@/features/join-page/queries";
import { AutoRefresh } from "@/features/payments/AutoRefresh";

const Waiting = styled.main`
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: var(--space-4);
`;

const DATE = new Intl.DateTimeFormat("en-CA", { dateStyle: "long", timeZone: "America/Toronto" });
const SINCE = new Intl.DateTimeFormat("en-CA", { month: "short", year: "numeric", timeZone: "America/Toronto" });

/**
 * Where PayPal sends them back after approving (`?subscription_id=`). Paying is confirmed with PayPal
 * here, so they're a member by the time the page shows; if PayPal isn't done yet, the page waits and
 * re-reads. What it shows comes from their saved subscription, never from the link.
 */
export default async function JoinThankYou({ searchParams }: PageProps<"/join/thank-you">) {
  const { subscription_id: id } = await searchParams;
  const joined = typeof id === "string" ? await loadJoined(id) : null;
  if (!joined) redirect("/join");
  if (!joined.active) {
    return (
      <Waiting>
        <AutoRefresh />
      </Waiting>
    );
  }
  const { content, tiers } = await getJoinPage();
  return (
    <Welcome
      planId={joined.tierId ?? undefined}
      tier={joined.tier ?? undefined}
      gift={joined.gift}
      since={SINCE.format(new Date(joined.joinedAt))}
      steps={withIcons(content.steps, 16)}
      tiers={tiers}
      renews={joined.renewsAt ? DATE.format(new Date(joined.renewsAt)) : null}
      referLink={null}
    />
  );
}
