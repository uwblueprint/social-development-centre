import "server-only";
import type { JoinPageContent, OfferedTier } from "./model";

/*
 * Demo data only: what's been published, kept in the dev server's memory so the join pages show it
 * straight away. Gone when the server restarts. The real store is the `join_page` row and `tiers`
 * (supabase/migrations/20261128000400_join_page.sql).
 */

/** The demo's tiers before anything is published: the placeholder plans on Justin's join page. */
export const DEMO_TIERS: OfferedTier[] = [
  { id: "supporter", name: "Supporter", price: 5 },
  { id: "member", name: "Member", price: 25 },
  { id: "sustainer", name: "Sustainer", price: 60 },
];

type Store = { content: JoinPageContent | null; publishedAt: string | null; tiers: OfferedTier[] };

const g = globalThis as typeof globalThis & { __sdcJoinPageDemo?: Store };

export function demoStore(): Store {
  g.__sdcJoinPageDemo ??= { content: null, publishedAt: null, tiers: DEMO_TIERS };
  g.__sdcJoinPageDemo.tiers ??= DEMO_TIERS;
  return g.__sdcJoinPageDemo;
}
