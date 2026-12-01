import { JoinPage } from "@/app/design/membership/JoinPage";
import { startJoin } from "@/features/join/actions";
import { SignupLinkClick } from "@/features/join/SignupLinkClick";
import { withIcons } from "@/features/join-page/JoinContent";
import { getJoinPage } from "@/features/join-page/queries";
import { parseUuid } from "@/features/referrals/types";
import { createClient } from "@/lib/supabase/server";

/**
 * Where anyone joins and pays: signup links (`?source=<slug>`, each load counts a click), a friend's
 * referral link (`?ref=<referral id>`) and "rejoin" all land here. `?paypal=cancelled` is PayPal's
 * Cancel: the form again, details kept. docs/backend/join.md.
 */
export default async function Join({ searchParams }: PageProps<"/join">) {
  const { source, ref, paypal } = await searchParams;
  const { content, tiers } = await getJoinPage();
  const referralId = parseUuid(ref);
  const referrer = referralId ? await referrerName(referralId) : undefined;
  const slug = typeof source === "string" ? source : undefined;
  const visit = crypto.randomUUID();
  return (
    <>
      {slug && <SignupLinkClick source={slug} visit={visit} />}
      <JoinPage
        content={{ heading: content.heading, subheading: content.subheading, benefits: withIcons(content.benefits) }}
        tiers={tiers}
        channel={referrer ? "referral" : "website"}
        referrer={referrer}
        cancelled={paypal === "cancelled"}
        start={startJoin.bind(null, { referralId: referrer ? referralId : undefined, source: slug, visit })}
      />
    </>
  );
}

async function referrerName(referralId: string): Promise<string | undefined> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return undefined;
  const supabase = await createClient();
  const { data } = await supabase.rpc("join_referrer", { p_referral_id: referralId });
  return data || undefined;
}
