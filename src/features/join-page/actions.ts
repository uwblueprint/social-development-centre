"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/features/auth/session";
import { DEMO_DATA } from "@/lib/demoData";
import type { Json } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { isIconName } from "./icons";
import {
  LIMITS,
  TIER_TAKEN_ERROR,
  tiersToPublish,
  toPublish,
  validate,
  validateTiers,
  type ActionResult,
  type JoinPageContent,
  type TierDraft,
} from "./model";
import { demoStore } from "./store";

/*
 * Publishing the join page: its content and the tiers it offers, together (publish_join_page applies both in
 * one transaction). Returns an ActionState instead of throwing, so the editor keeps the admin's changes.
 */

const copy = {
  invalid: "Some fields can't be published yet. Check the ones marked",
  failed: "Couldn't publish. Your changes are still here",
  stale: "Someone else published changes. Reload to view them.",
  session: "You've been signed out. Sign in again in another tab, then try again. Your changes are still here",
};

function refresh() {
  revalidatePath("/join", "layout");
  revalidatePath("/design/membership", "layout");
  revalidatePath("/admin/join-page");
  revalidatePath("/admin/payments");
}

function checks(content: JoinPageContent, tiers: TierDraft[]): boolean {
  const counts =
    content.benefits.length >= LIMITS.minBenefits &&
    content.benefits.length <= LIMITS.maxBenefits &&
    content.steps.length <= LIMITS.maxSteps &&
    tiers.length >= LIMITS.minTiers &&
    tiers.length <= LIMITS.maxTiers;
  const icons = [...content.benefits, ...content.steps].every((i) => isIconName(i.icon));
  return counts && icons && validate(content).length === 0 && validateTiers(tiers).length === 0;
}

/** `version`: the one the editor loaded (loadJoinPage). A publish from an older copy is refused and changes nothing. */
export async function publishJoinPage(content: JoinPageContent, tiers: TierDraft[], version?: string | null): Promise<ActionResult> {
  const clean = toPublish(content);
  if (!checks(clean, tiers)) return { status: "error", message: copy.invalid };

  if (DEMO_DATA) {
    const store = demoStore();
    store.content = clean;
    store.publishedAt = new Date().toISOString();
    store.tiers = tiersToPublish(tiers).map((t) => ({ id: t.id ?? crypto.randomUUID(), name: t.name, price: t.price_cad }));
    refresh();
    return { status: "success", data: { publishedAt: store.publishedAt } };
  }

  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("publish_join_page", {
    p_content: clean as unknown as Json,
    p_tiers: tiersToPublish(tiers) as unknown as Json,
    p_version: version ?? undefined,
  });
  if (error) {
    if (error.code === "42501") return { status: "error", message: copy.session };
    if (error.code === "55000") return { status: "error", message: copy.stale, data: { stale: true } };
    if (error.code === "23505") return { status: "error", message: TIER_TAKEN_ERROR };
    console.error("[join-page] publish_join_page failed:", error.message);
    return { status: "error", message: error.code === "22023" ? copy.invalid : copy.failed };
  }
  refresh();
  const published = data as { published_at?: string; version?: string } | string | null;
  if (typeof published === "object" && typeof published?.version === "string") {
    return { status: "success", data: { publishedAt: published.published_at, version: published.version } };
  }
  // A database without 20261202000800 returns only the time: no version, so the next publish from this editor is refused, not unchecked.
  return { status: "success", data: { publishedAt: typeof published === "string" ? published : undefined, version: "" } };
}
