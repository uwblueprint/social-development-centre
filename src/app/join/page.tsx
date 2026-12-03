import { LoadFailed } from "@/app/_components/LoadFailed";
import { JoinPage } from "@/app/design/membership/JoinPage";
import { startJoin } from "@/features/join/actions";
import { giftsEnabled } from "@/features/join/gifts";
import { SignupLinkClick } from "@/features/join/SignupLinkClick";
import { withIcons } from "@/features/join-page/JoinContent";
import { loadJoinPage } from "@/features/join-page/queries";
import { parseUuid } from "@/features/referrals/types";
import { createClient } from "@/lib/supabase/server";
import { createSecretClient } from "@/lib/supabase/secret";

/**
 * Where anyone joins and pays: signup links (`?source=<slug>`, each load counts a click, except coming back from PayPal's Cancel), a friend's
 * referral link (`?ref=<referral id>`) and "rejoin" all land here. `?paypal=cancelled` is PayPal's
 * Cancel: the form again, details kept. If the page's content and tiers can't be read, "We couldn't load
 * this page" with Try again: never placeholder tiers or a form. docs/backend/join.md.
 */
export default async function Join({ searchParams }: PageProps<"/join">) {
  const { source, ref, paypal } = await searchParams;
  const page = await loadJoinPage();
  if (page.status === "error") return <LoadFailed />;
  const { content, tiers } = page.data;
  const referralId = parseUuid(ref);
  const referrer = referralId ? await referrerName(referralId) : undefined;
  // As a link is typed or pasted: capitals, a trailing slash, or the parameter twice still find the link.
  const typed = (Array.isArray(source) ? source[0] : source)?.trim().toLowerCase().replace(/\/+$/, "");
  const slug = typed && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(typed) ? typed : undefined;
  const visit = crypto.randomUUID();
  const gifts = await giftsOffered();
  return (
    <>
      {slug && paypal !== "cancelled" && <SignupLinkClick source={slug} visit={visit} />}
      <JoinPage
        content={{ heading: content.heading, subheading: content.subheading, benefits: withIcons(content.benefits) }}
        tiers={tiers}
        channel={referrer ? "referral" : "website"}
        referrer={referrer}
        cancelled={paypal === "cancelled"}
        giftEnabled={gifts}
        start={startJoin.bind(null, { referralId, source: slug, visit })}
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

/** "Support gifted memberships" shows when the switch is on and the database is ready for gifts. */
async function giftsOffered(): Promise<boolean> {
  if (!giftsEnabled()) return false;
  const db = createSecretClient();
  if (!db) return false;
  const { data, error } = await db.rpc("gifts_ready");
  return !error && data === true;
}
