import type { Metadata } from "next";
import { getJoinPage } from "@/features/join-page/queries";
import { payAgainByToken, resumeByToken } from "@/features/payments/actions";
import { paypalManagePaymentsUrl } from "@/features/payments/config";
import { updatePaymentCopy as copy } from "@/features/payments/copy";
import { UpdatePayment } from "@/features/payments/UpdatePayment";
import { lookUpPaymentUpdate } from "@/features/payments/updateLink";
import { parseToken } from "@/features/unsubscribe/load";
import { LightOnly } from "@/features/unsubscribe/parts";

export const metadata: Metadata = { title: copy.pageTitle, robots: { index: false } };

/**
 * The payment update link an admin copies from People when a member's PayPal payment fails. No sign-in: the
 * token is the subscription's `update_token`. Opening it changes nothing (email scanners open links); only
 * Resume membership and Pay again do. Pay again offers the memberships on the join page. docs/backend/payments.md.
 */
export default async function UpdatePaymentPage({ params }: { params: Promise<{ token: string }> }) {
  const token = parseToken((await params).token);
  const [lookup, { tiers }] = await Promise.all([lookUpPaymentUpdate(token), getJoinPage()]);
  return (
    <>
      <LightOnly />
      <UpdatePayment
        lookup={lookup}
        tiers={tiers}
        managePaymentsUrl={paypalManagePaymentsUrl()}
        onResume={resumeByToken.bind(null, token ?? "")}
        onPayAgain={payAgainByToken.bind(null, token ?? "")}
      />
    </>
  );
}
