import "server-only";
import { DEMO_DATA } from "@/lib/demoData";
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
    const supabase = await createClient();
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
 * For the member-facing join pages: never fails. If the read fails, today's copy and no tiers (the page then
 * shows its own placeholder tiers), so the page people pay on always renders.
 */
export async function getJoinPage(): Promise<JoinPageData> {
  const result = await loadJoinPage();
  return result.status === "ok" ? result.data : { content: DEFAULT_JOIN_PAGE, publishedAt: null, tiers: [], version: null };
}
