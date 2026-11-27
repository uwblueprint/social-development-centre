"use client";

import { SAVING_FOR, useStateLab } from "../_state-lab/useStateLab";
import type { SubscriptionState } from "@/features/unsubscribe/actions";
import { unsubscribeCopy as copy } from "@/features/unsubscribe/copy";
import { UnsubscribeFlow as Flow, type EmailScreen, type UnsubscribePerson } from "@/features/unsubscribe/UnsubscribeFlow";
import { demoMember, formatDate, tierById } from "./data";

/*
 * The email flow on demo data: the real page's flow (src/features/unsubscribe/UnsubscribeFlow.tsx)
 * with demo actions, the reason question and "Cancel membership" (both hidden on the real page until
 * their backend exists), and the State lab for every state the real page can be in.
 */

export type { EmailScreen };

export interface EmailFlowStart {
  screen: Exclude<EmailScreen, "broken">;
  tierId: string;
}

const LONG_TIER = "Sustainer and Community Champion of the Waterloo Region";

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

export function UnsubscribeFlow({ start }: { start: EmailFlowStart }) {
  const lab = useStateLab({
    data: [
      { id: "already-unsubscribed", label: "Already unsubscribed", description: "people.unsubscribed_at is set: the page opens on “You're unsubscribed from emails”." },
      { id: "not-member", label: "Not a member", description: "No memberships row: no membership line and no Cancel membership." },
      { id: "no-tier", label: "No tier", description: "memberships.tier_id is null (added by hand): “Your membership is still active…”." },
      { id: "no-renewal", label: "No renewal date", description: "No active PayPal subscription (manual add, imported) or the date has passed: no “renews on”." },
    ],
    actions: [
      { id: "link-stopped-working", label: "Link stopped working", description: "The token matched nobody when the button was pressed (the person was deleted)." },
    ],
    notApplicable: [
      "loading",
      "slowLoading",
      "empty",
      "noPermission",
      "sessionExpired",
      "offline",
      "reconnecting",
      "readOnly",
      "sectionFailed",
      "sectionEmpty",
      "partialData",
      "staleData",
      "manyItems",
      "singleItem",
      "conflict",
      "validationError",
      "rateLimited",
      "actionDenied",
      "undoExpired",
    ],
  });

  // "Couldn't load" is the record failing to read: the page still works, it just says nothing about a membership.
  const person: UnsubscribePerson | null = lab.loadFailed
    ? null
    : {
        unsubscribed: lab.is("already-unsubscribed"),
        membership:
          lab.is("not-member") || !demoMember.isMember
            ? null
            : {
                tierName: lab.is("no-tier") ? null : lab.longText ? LONG_TIER : tierById(start.tierId).name,
                renewsOn: lab.is("no-renewal") ? null : formatDate(demoMember.renewsOn),
              },
      };

  const initialScreen: EmailScreen = lab.notFound ? "broken" : person?.unsubscribed ? "unsubscribed" : start.screen;

  /** Saving holds the button's spinner for a few seconds; Save failed and Link stopped working answer like the server. */
  async function demoAction(failed: string): Promise<SubscriptionState> {
    await wait(lab.saving ? SAVING_FOR : 300);
    if (lab.is("link-stopped-working")) return { status: "error", data: { brokenLink: true } };
    if (lab.saveFailed) return { status: "error", message: failed };
    return { status: "success" };
  }

  return (
    <Flow
      // A lab switch starts the flow fresh, like opening the link again.
      key={JSON.stringify([initialScreen, person])}
      initialScreen={initialScreen}
      person={person}
      onUnsubscribe={() => demoAction(copy.unsubscribeFailed)}
      onResubscribe={() => demoAction(copy.resubscribeFailed)}
      askReason
      cancelHref="/design/cancel-membership?step=reasons"
      alwaysBack
    />
  );
}
