import type { Metadata } from "next";
import { LoadFailed } from "@/app/_components/LoadFailed";
import { referFriend } from "@/features/referrals/actions";
import { copy } from "@/features/referrals/copy";
import { lookUpReferrer } from "@/features/referrals/load";
import { ReferPage } from "@/features/referrals/ReferPage";
import { parseUuid } from "@/features/referrals/types";

export const metadata: Metadata = { title: copy.pageTitle, robots: { index: false } };

// Room for the emails this page's actions send once their response has gone.
export const maxDuration = 60;

/**
 * The page behind every member email's "Refer a friend" link. No sign-in: the token is the member's
 * person token (`people.unsubscribe_token`). A token that isn't a current member's shows "This link
 * doesn't work"; a read that fails shows "We couldn't load this page" with Try again.
 */
export default async function ReferPageRoute({ params }: { params: Promise<{ token: string }> }) {
  const token = parseUuid((await params).token);
  const lookup = await lookUpReferrer(token);
  if (lookup.status === "unread") return <LoadFailed />;
  const firstName = lookup.status === "found" ? lookup.firstName : null;
  return <ReferPage referrerFirstName={firstName} onRefer={referFriend.bind(null, token ?? "")} />;
}
