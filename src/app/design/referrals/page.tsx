import type { Metadata } from "next";
import { copy } from "./copy";
import { ReferDesign } from "./ReferDesign";

export const metadata: Metadata = { title: copy.pageTitle };

/**
 * The member's Refer a friend page on demo data, on the split layout. The photo is a banner above the form; `?layout=split` puts it beside the
 * form instead. It defaults to the Figma design; `?panel=hex` and `?panel=overlay` show the two earlier
 * versions. See data.ts for emails that trigger each result.
 * Related screens: /design/referrals/footer (the refer link in the email footer) and /design/referrals/email (the
 * invite email the friend gets).
 */
export default async function ReferralsDesign({ searchParams }: {
  searchParams: Promise<{ panel?: string; layout?: string }>;
}) {
  const { panel, layout } = await searchParams;
  return (
    <ReferDesign
      panel={panel === "overlay" || panel === "hex" ? panel : "figma"}
      layout={layout === "split" ? "split" : "banner"}
    />
  );
}
