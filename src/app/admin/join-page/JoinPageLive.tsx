"use client";

import { useRouter } from "next/navigation";
import { publishJoinPage } from "@/features/join-page/actions";
import { JoinPageEditor, JoinPageEditorFailed } from "@/features/join-page/JoinPageEditor";
import type { JoinPageContent, OfferedTier } from "@/features/join-page/model";

/**
 * The Join page on real data: the editor publishing through publish_join_page. After a publish the page loads
 * again, so new tiers come back with their ids. `failed`: get_join_page failed, so nothing is shown to edit
 * (editing today's copy and publishing it would overwrite what's live).
 */
export function JoinPageLive(props: { failed: true } | { failed?: false; published: JoinPageContent; tiers: OfferedTier[] }) {
  const router = useRouter();
  if (props.failed) return <JoinPageEditorFailed onRetry={() => router.refresh()} />;
  // Tiers added in a publish come back with ids: start the editor again from them, so they aren't added twice.
  return <JoinPageEditor key={props.tiers.map((t) => t.id).join()} published={props.published} tiers={props.tiers} publish={publishJoinPage} onPublished={() => router.refresh()} />;
}
