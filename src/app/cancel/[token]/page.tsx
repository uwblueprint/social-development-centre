import type { Metadata } from "next";
import { switchTierByToken } from "@/features/cancel-membership/actions";
import { CancelFlow } from "@/features/cancel-membership/CancelFlow";
import { cancelCopy as copy } from "@/features/cancel-membership/copy";
import { lookUpCancel } from "@/features/cancel-membership/load";
import { loadPayLess } from "@/features/cancel-membership/payLess";
import { cancelByToken } from "@/features/payments/actions";
import { resubscribe, unsubscribeInstead } from "@/features/unsubscribe/actions";
import { lookUpUnsubscribe, parseToken } from "@/features/unsubscribe/load";
import { LightOnly } from "@/features/unsubscribe/parts";

export const metadata: Metadata = { title: copy.pageTitle, robots: { index: false } };

// Room for the emails this page's actions send once their response has gone.
export const maxDuration = 60;

/**
 * The page behind the Cancel membership link in SDC's emails and on the unsubscribe page. No sign-in:
 * the token is the person's `people.unsubscribe_token`. Opening it changes nothing (email scanners open
 * links); Confirm cancellation, Unsubscribe from emails on the "too many emails" offer, or approving a lower tier in
 * PayPal from the "too expensive" offer, does.
 */
export default async function CancelPage({ params, searchParams }: PageProps<"/cancel/[token]">) {
  const token = parseToken((await params).token);
  const { demo } = await searchParams;
  const [lookup, emails, payLess] = await Promise.all([
    lookUpCancel(token),
    lookUpUnsubscribe(token),
    loadPayLess(token, typeof demo === "string" ? demo : undefined),
  ]);
  return (
    <>
      <LightOnly />
      <CancelFlow
        lookup={lookup}
        person={emails.status === "found" ? emails.person : null}
        payLess={lookup.status === "found" && !lookup.member ? null : payLess}
        onCancel={cancelByToken.bind(null, token ?? "")}
        onUnsubscribe={unsubscribeInstead.bind(null, token ?? "")}
        onResubscribe={resubscribe.bind(null, token ?? "")}
        onSwitch={switchTierByToken.bind(null, token ?? "")}
      />
    </>
  );
}
