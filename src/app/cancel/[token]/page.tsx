import type { Metadata } from "next";
import { CancelFlow } from "@/features/cancel-membership/CancelFlow";
import { cancelCopy as copy } from "@/features/cancel-membership/copy";
import { lookUpCancel } from "@/features/cancel-membership/load";
import { cancelByToken } from "@/features/payments/actions";
import { parseToken } from "@/features/unsubscribe/load";
import { LightOnly } from "@/features/unsubscribe/parts";

export const metadata: Metadata = { title: copy.pageTitle, robots: { index: false } };

// Room for the emails this page's actions send once their response has gone.
export const maxDuration = 60;

/**
 * The page behind the Cancel membership link in SDC's emails and on the unsubscribe page. No sign-in:
 * the token is the person's `people.unsubscribe_token`. Opening it changes nothing (email scanners open
 * links); Confirm cancellation does.
 */
export default async function CancelPage({ params }: { params: Promise<{ token: string }> }) {
  const token = parseToken((await params).token);
  return (
    <>
      <LightOnly />
      <CancelFlow lookup={await lookUpCancel(token)} onCancel={cancelByToken.bind(null, token ?? "")} />
    </>
  );
}
