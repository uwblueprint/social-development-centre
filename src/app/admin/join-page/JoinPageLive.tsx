"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { publishJoinPage } from "@/features/join-page/actions";
import { JoinPageEditor, JoinPageEditorFailed } from "@/features/join-page/JoinPageEditor";
import type { JoinPageContent, OfferedTier, TierDraft } from "@/features/join-page/model";

/**
 * The Join page on real data: the editor publishing through publish_join_page. After a publish the page loads
 * again, so new tiers come back with their ids. `failed`: get_join_page failed, so nothing is shown to edit
 * (editing today's copy and publishing it would overwrite what's live).
 */
type Loaded = { published: JoinPageContent; tiers: OfferedTier[]; version: string | null; memberCounts: Record<string, number> | null };

export function JoinPageLive(props: { failed: true } | ({ failed?: false } & Loaded)) {
  const router = useRouter();
  if (props.failed) return <JoinPageEditorFailed onRetry={() => router.refresh()} />;
  // Tiers added in a publish come back with ids: start the editor again from them, so they aren't added twice.
  return <Editor key={props.tiers.map((t) => t.id).join()} {...props} />;
}

/**
 * The version goes with what this editor is showing: the one it started from, then the one its own publish
 * made. A newer one arriving in props isn't taken, since the fields on screen are still the older copy.
 */
function Editor({ published, tiers, version, memberCounts }: Loaded) {
  const router = useRouter();
  const [loaded, setLoaded] = useState(version);
  async function publish(content: JoinPageContent, drafts: TierDraft[]) {
    const result = await publishJoinPage(content, drafts, loaded);
    if (result.status === "success") setLoaded(result.data?.version ?? "");
    return result;
  }
  return <JoinPageEditor published={published} tiers={tiers} memberCounts={memberCounts} publish={publish} onPublished={() => router.refresh()} />;
}
