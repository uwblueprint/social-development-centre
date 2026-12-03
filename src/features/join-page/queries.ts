import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { listTiers } from "@/features/tiers/queries";
import { CAST, currentTier, isCancelled } from "@/lib/demo/world";
import { DEMO_DATA } from "@/lib/demoData";
import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { DEFAULT_JOIN_PAGE, readContent, type JoinPageContent, type OfferedTier } from "./model";
import { demoStore } from "./store";

export interface JoinPageData {
  content: JoinPageContent;
  /** When it was last published; null while the page still shows today's copy. */
  publishedAt: string | null;
  /** The tiers offered, in order. */
  tiers: OfferedTier[];
  /** What the editor sends back when it publishes, so a publish from an older copy is refused. */
  version: string | null;
}

export type JoinPageLoad = { status: "ok"; data: JoinPageData } | { status: "error" };

type Row = { content: unknown; published_at: string | null; tiers: { id: string; name: string; price_cad: number }[] | null; version?: string | null };

/**
 * The join page's content and tiers, from `get_join_page()` (open to everyone, so it works signed out).
 * With demo data it's whatever was published since the dev server started.
 */
export async function loadJoinPage(): Promise<JoinPageLoad> {
  if (DEMO_DATA) {
    const store = demoStore();
    return { status: "ok", data: { content: readContent(store.content), publishedAt: store.publishedAt, tiers: store.tiers, version: null } };
  }
  try {
    return await readJoinPage(await createClient());
  } catch (error) {
    console.error("[join-page] get_join_page failed:", error);
    return { status: "error" };
  }
}

/** `get_join_page()` on the given client. A failed read is "error", never empty content or no tiers. */
export async function readJoinPage(supabase: Pick<SupabaseClient<Database>, "rpc">): Promise<JoinPageLoad> {
  try {
    const { data, error } = await supabase.rpc("get_join_page");
    if (error) {
      console.error("[join-page] get_join_page failed:", error.message);
      return { status: "error" };
    }
    const row = (data ?? {}) as Row;
    return {
      status: "ok",
      data: {
        content: readContent(row.content),
        publishedAt: row.published_at ?? null,
        tiers: (row.tiers ?? []).map((t) => ({ id: t.id, name: t.name, price: t.price_cad })),
        version: row.version ?? null,
      },
    };
  } catch (error) {
    console.error("[join-page] get_join_page failed:", error);
    return { status: "error" };
  }
}

/**
 * For the design screens and the pay-again list: never fails. If the read fails, today's copy and no tiers.
 * The pages people pay on (/join, /join/thank-you) use loadJoinPage and show a failed load instead.
 */
export async function getJoinPage(): Promise<JoinPageData> {
  const result = await loadJoinPage();
  return result.status === "ok" ? result.data : { content: DEFAULT_JOIN_PAGE, publishedAt: null, tiers: [], version: null };
}

/** How many current members (a memberships row) are on each offered tier, by id. Null when it can't be read. */
export async function loadTierMemberCounts(): Promise<Record<string, number> | null> {
  if (DEMO_DATA) {
    const counts: Record<string, number> = Object.fromEntries(demoStore().tiers.map((t) => [t.id, 0]));
    for (const p of CAST) {
      const id = currentTier(p)?.tierId;
      if (id && id in counts && !isCancelled(p)) counts[id] += 1;
    }
    return counts;
  }
  try {
    return Object.fromEntries((await listTiers()).map((t) => [t.id, t.memberCount]));
  } catch (error) {
    console.error("[join-page] counting tier members failed:", error);
    return null;
  }
}
