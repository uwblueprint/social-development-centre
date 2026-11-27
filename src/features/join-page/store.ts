import "server-only";
import type { JoinPageContent } from "./model";

/*
 * Demo data only: what's been published, kept in the dev server's memory so the join pages show it
 * straight away. Gone when the server restarts. The real store is the `join_page` row
 * (docs/backend/launch-gaps/join-page.md).
 */

type Store = { content: JoinPageContent | null; publishedAt: string | null };

const g = globalThis as typeof globalThis & { __sdcJoinPageDemo?: Store };

export function demoStore(): Store {
  g.__sdcJoinPageDemo ??= { content: null, publishedAt: null };
  return g.__sdcJoinPageDemo;
}
