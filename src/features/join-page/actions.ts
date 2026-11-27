"use server";

import { revalidatePath } from "next/cache";
import { DEMO_DATA } from "@/lib/demoData";
import { LIMITS, toPublish, validate, type ActionResult, type JoinPageContent } from "./model";
import { isIconName } from "./icons";
import { demoStore } from "./store";

/*
 * Publishing the join page. Only demo data has storage today: the editor is hidden without it. When the
 * backend lands, call `publish_join_page` here after `requireAdmin()` (docs/backend/launch-gaps/join-page.md).
 */

const copy = {
  invalid: "Some fields can't be published yet. Check the ones marked",
  failed: "Couldn't publish. Your changes are still here",
};

export async function publishJoinPage(content: JoinPageContent): Promise<ActionResult> {
  if (!DEMO_DATA) return { status: "error", message: copy.failed };
  const clean = toPublish(content);
  const counts =
    clean.benefits.length >= LIMITS.minBenefits && clean.benefits.length <= LIMITS.maxBenefits && clean.steps.length <= LIMITS.maxSteps;
  const icons = [...clean.benefits, ...clean.steps].every((i) => isIconName(i.icon));
  if (!counts || !icons || validate(clean).length > 0) return { status: "error", message: copy.invalid };
  const store = demoStore();
  store.content = clean;
  store.publishedAt = new Date().toISOString();
  revalidatePath("/join", "layout");
  revalidatePath("/design/membership", "layout");
  revalidatePath("/admin/signup-links");
  return { status: "success" };
}
