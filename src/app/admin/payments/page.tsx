import type { Metadata } from "next";
import { requireAdmin } from "@/features/auth/session";
import { DEMO_DATA } from "@/lib/demoData";
import { demoPayments, emptyPayments } from "./data";
import { GridOverlay } from "./GridOverlay";
import { loadPayments } from "./load";
import { PaymentsPage } from "./PaymentsPage";

export const metadata: Metadata = { title: "Payments" };

/**
 * On demo data (NEXT_PUBLIC_DEMO_DATA=1) every other state is in the State lab (bottom left), stored as ?lab=...
 * Otherwise the page reads Supabase (load.ts). Add ?grid to draw alignment lines.
 */
export default async function Payments({ searchParams }: PageProps<"/admin/payments">) {
  const { grid } = await searchParams;
  const overlay = grid !== undefined && <GridOverlay />;
  if (DEMO_DATA)
    return (
      <>
        <PaymentsPage data={demoPayments} />
        {overlay}
      </>
    );

  await requireAdmin();
  const result = await loadPayments();
  return (
    <>
      {result.status === "ok" ? (
        <PaymentsPage data={result.data} />
      ) : (
        <PaymentsPage data={{ ...emptyPayments, tiers: [], live: { tiersFailed: true } }} loadFailed />
      )}
      {overlay}
    </>
  );
}
