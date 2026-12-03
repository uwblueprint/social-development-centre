import type { Metadata } from "next";
import { cancelCopy as copy } from "@/features/cancel-membership/copy";
import { loadPlanReturn } from "@/features/cancel-membership/payLess";
import { PlanReturn } from "@/features/cancel-membership/PlanReturn";
import { parseToken } from "@/features/unsubscribe/load";
import { LightOnly } from "@/features/unsubscribe/parts";

export const metadata: Metadata = { title: copy.pageTitle, robots: { index: false }, referrer: "no-referrer" };

/**
 * Where PayPal sends a member back from approving a lower tier. The token is the plan-change request's own, good for
 * this page only. Opening it changes nothing.
 */
export default async function PlanReturnPage({ params, searchParams }: PageProps<"/cancel/plan/[token]">) {
  const token = parseToken((await params).token);
  const { paypal, demo } = await searchParams;
  const result = await loadPlanReturn(token, typeof demo === "string" ? demo : undefined);
  return (
    <>
      <LightOnly />
      <PlanReturn result={result} left={paypal === "cancelled"} />
    </>
  );
}
