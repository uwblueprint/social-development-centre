import { redirect } from "next/navigation";
import { styled } from "next-yak";
import { LoadFailed } from "@/app/_components/LoadFailed";
import { Welcome } from "@/app/design/membership/welcome/Welcome";
import { loadJoined } from "@/features/join/complete";
import { withIcons } from "@/features/join-page/JoinContent";
import { loadJoinPage } from "@/features/join-page/queries";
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
 * re-reads. What it shows comes from their saved subscription, never from the link. A read that fails
 * shows "We couldn't load this page" with Try again; only a read that finds no join of ours goes to /join.
 */
export default async function JoinThankYou({ searchParams }: PageProps<"/join/thank-you">) {
  const { subscription_id: id } = await searchParams;
  const result = typeof id === "string" ? await loadJoined(id) : ({ status: "none" } as const);
  if (result.status === "failed") return <LoadFailed />;
  if (result.status === "none") redirect("/join");
  const { joined } = result;
  if (!joined.active) {
    return (
      <Waiting>
        <AutoRefresh />
      </Waiting>
    );
  }
  const page = await loadJoinPage();
  if (page.status === "error") return <LoadFailed />;
  const { content, tiers } = page.data;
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
