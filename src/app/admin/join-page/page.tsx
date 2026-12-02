import type { Metadata } from "next";
import { ListPage } from "@/components/patterns/ListPage";
import { requireAdmin } from "@/features/auth/session";
import { loadJoinPage, loadTierMemberCounts } from "@/features/join-page/queries";
import { DEMO_DATA } from "@/lib/demoData";
import { JoinPageDemo } from "./JoinPageDemo";
import { JoinPageLive } from "./JoinPageLive";

export const metadata: Metadata = { title: "Join page" };

/**
 * The join page's heading, subheading, benefits, "What happens next" steps and tiers. Real data reads
 * get_join_page and publishes with publish_join_page (supabase/migrations/20261128000400_join_page.sql).
 * On demo data, publishing is kept in the dev server's memory and the State lab has every state.
 */
export default async function JoinPageRoute() {
  if (DEMO_DATA) {
    const [result, memberCounts] = await Promise.all([loadJoinPage(), loadTierMemberCounts()]);
    const data = result.status === "ok" ? result.data : null;
    return <ListPage>{data && <JoinPageDemo published={data.content} tiers={data.tiers} memberCounts={memberCounts} />}</ListPage>;
  }
  await requireAdmin();
  const [result, memberCounts] = await Promise.all([loadJoinPage(), loadTierMemberCounts()]);
  return (
    <ListPage>
      {result.status === "ok" ? (
        <JoinPageLive published={result.data.content} tiers={result.data.tiers} version={result.data.version} memberCounts={memberCounts} />
      ) : (
        <JoinPageLive failed />
      )}
    </ListPage>
  );
}
