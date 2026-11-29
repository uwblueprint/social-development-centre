import type { Metadata } from "next";
import { resubscribe, unsubscribe } from "@/features/unsubscribe/actions";
import { unsubscribeCopy as copy } from "@/features/unsubscribe/copy";
import { lookUpUnsubscribe, parseToken } from "@/features/unsubscribe/load";
import { LightOnly } from "@/features/unsubscribe/parts";
import { UnsubscribeFlow } from "@/features/unsubscribe/UnsubscribeFlow";

export const metadata: Metadata = { title: copy.pageTitle, robots: { index: false } };

/**
 * The page behind every SDC email's Unsubscribe link (src/features/automatic-emails/render.ts). No
 * sign-in: the token is the person's `people.unsubscribe_token`. Opening it changes nothing (email
 * scanners open links); the Unsubscribe button does. Someone already unsubscribed lands on "You're
 * unsubscribed from emails". A token that isn't anyone's shows "This link doesn't work".
 *
 * Hidden until its backend exists (docs/backend/unsubscribe.md): the "why are you unsubscribing?" question.
 */
export default async function UnsubscribePage({ params }: { params: Promise<{ token: string }> }) {
  const token = parseToken((await params).token);
  const lookup = await lookUpUnsubscribe(token);
  const person = lookup.status === "found" ? lookup.person : null;

  return (
    <>
      <LightOnly />
      <UnsubscribeFlow
        initialScreen={lookup.status === "unknown" ? "broken" : person?.unsubscribed ? "unsubscribed" : "preferences"}
        person={person}
        onUnsubscribe={unsubscribe.bind(null, token ?? "")}
        onResubscribe={resubscribe.bind(null, token ?? "")}
        cancelHref={token ? `/cancel/${token}` : undefined}
      />
    </>
  );
}
