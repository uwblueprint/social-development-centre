"use client";

/*
 * The Join page tab on demo data, with every state declared for the State lab (docs/design/state-lab.md).
 *
 * Where each comes from:
 * - The content is one request (`get_join_page`): it can be slow or fail; the links tab still works.
 * - Before the first publish nothing is stored: the editor starts from today's copy.
 * - Publishing is the one write (`publish_join_page`): it can be slow or fail, and the server checks the
 *   same limits as the form (join-page.md).
 * - Limits: 3 to 5 benefits, 0 to 3 steps, and a length on every field (model.ts LIMITS).
 */
import * as React from "react";
import { useRouter } from "next/navigation";
import { SAVING_FOR, useLabLoad, useStateLab } from "@/app/design/_state-lab/useStateLab";
import { publishJoinPage } from "@/features/join-page/actions";
import { currentCommunityPhoto, saveCommunityPhoto } from "@/features/join-page/communityPhoto";
import { JoinPageEditor, JoinPageEditorFailed, JoinPageEditorLoading } from "@/features/join-page/JoinPageEditor";
import { LIMITS, type JoinPageContent, type JoinPageItem, type OfferedTier, type TierDraft } from "@/features/join-page/model";

const JOIN_PAGE_LAB = {
  data: [
    { id: "at-limits", label: "At the limits", description: "5 benefits, 3 steps and 6 tiers, every field full: no Add buttons, the counters show." },
    { id: "fewest", label: "Fewest allowed", description: "3 benefits and 1 tier (no Remove) and no steps: the thank-you page leaves What happens next out." },
  ],
  actions: [
    { id: "publish-failed", label: "Couldn't publish", description: "Publish fails. The edits stay, with a message and Try again under the title." },
  ],
  notApplicable: [
    // App-wide, handled by the admin shell and kit.
    "notFound",
    "noPermission",
    "sessionExpired",
    "offline",
    "reconnecting",
    "readOnly",
    "rateLimited",
    "actionDenied",
    // One record, never empty: before the first publish it's today's copy.
    "empty",
    "sectionEmpty",
    "sectionFailed",
    "partialData",
    "staleData",
    "manyItems",
    "singleItem",
    // Nothing is saved until Publish, and publishing has no undo.
    "saveFailed",
    "undoExpired",
    // The form checks the same rules the server does before it publishes.
    "validationError",
    // Two admins publishing at once: the last publish wins (join-page.md).
    "conflict",
  ],
} as const;

const fill = (text: string, max: number) => (text + " " + text.repeat(Math.ceil(max / Math.max(1, text.length)))).slice(0, max).trimEnd();
const longWord = (max: number) => "Neighbourhoodassociationmembership".repeat(4).slice(0, max);

function item(id: string, icon: string, name: string, description: string): JoinPageItem {
  return { id, icon, name, description };
}

function atLimits(c: JoinPageContent, long: boolean): JoinPageContent {
  const text = (s: string, max: number) => (long ? longWord(max) : fill(s, max));
  const benefits = [...c.benefits, item("extra", "HeartHandshake", "Support local advocacy", "Your fee funds research and community campaigns.")]
    .slice(0, LIMITS.maxBenefits)
    .map((b) => ({ ...b, name: text(b.name, LIMITS.name), description: text(b.description, LIMITS.benefitDescription) }));
  const steps = c.steps.map((s) => ({ ...s, name: text(s.name, LIMITS.name), description: text(s.description, LIMITS.stepDescription) }));
  return { heading: text(c.heading, LIMITS.heading), subheading: text(c.subheading, LIMITS.subheading), benefits, steps };
}

const RETRY_FOR = 800;

export function JoinPageDemo({
  published,
  tiers,
  memberCounts,
}: {
  published: JoinPageContent;
  tiers: OfferedTier[];
  memberCounts: Record<string, number> | null;
}) {
  const router = useRouter();
  const lab = useStateLab(JOIN_PAGE_LAB);
  const load = useLabLoad(lab);
  const [retrying, setRetrying] = React.useState(false);
  React.useEffect(() => {
    if (!retrying) return;
    const t = window.setTimeout(() => setRetrying(false), RETRY_FOR);
    return () => window.clearTimeout(t);
  }, [retrying]);

  if (load.loading || retrying) return <JoinPageEditorLoading takingLonger={load.takingLonger} />;
  if (lab.loadFailed) return <JoinPageEditorFailed onRetry={() => setRetrying(true)} />;

  let content = published;
  if (lab.is("at-limits") || lab.longText) content = atLimits(published, lab.longText);
  if (lab.is("fewest")) content = { ...content, benefits: content.benefits.slice(0, LIMITS.minBenefits), steps: [] };

  // At the limits: six tiers, names at 60 characters.
  let offered = tiers;
  if (lab.is("at-limits") || lab.longText)
    offered = Array.from({ length: LIMITS.maxTiers }, (_, i) => {
      const t = tiers[i] ?? { id: `extra-${i}`, name: `Tier ${i + 1}`, price: (i + 1) * 10 };
      return { ...t, name: lab.longText ? longWord(LIMITS.tierName) : fill(t.name, LIMITS.tierName), price: LIMITS.maxPrice };
    });
  if (lab.is("fewest")) offered = tiers.slice(0, LIMITS.minTiers);

  async function publish(next: JoinPageContent, nextTiers: TierDraft[]) {
    if (lab.saving) await new Promise((r) => window.setTimeout(r, SAVING_FOR));
    if (lab.is("publish-failed")) return { status: "error" as const, message: "Couldn't publish. Your changes are still here" };
    return publishJoinPage(next, nextTiers);
  }

  // A new key when a lab state changes the starting content, so the editor starts again from it. So do new
  // tier ids after a publish, so tiers added then aren't added twice.
  const key = `${lab.is("at-limits")}-${lab.longText}-${lab.is("fewest")}-${offered.map((t) => t.id).join()}`;
  return (
    <JoinPageEditor
      key={key}
      published={content}
      tiers={offered}
      memberCounts={memberCounts}
      publish={publish}
      onPublished={() => router.refresh()}
      // The community photo: demo only (kept in this browser) until it has storage.
      photo={{ published: currentCommunityPhoto(), save: saveCommunityPhoto }}
    />
  );
}
