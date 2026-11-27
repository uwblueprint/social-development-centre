"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { styled } from "next-yak";
import { Button } from "@/components/ui/Button";
import { AppToastProvider, useToast } from "@/components/ui/Toast";
import { unsubscribeCopy as copy } from "./copy";
import { demoMember, emailReasons, formatDate, tierById, type EmailReason } from "./data";
import { Options, Template, useFocusHeadingOn } from "./parts";

/*
 * The email flow: footer link 1 in every SDC email. "Unsubscribe from SDC emails" asks why they're
 * unsubscribing (one answer, optional), then, after "Unsubscribe", the unsubscribed page (members hear their membership is still active, with the
 * quiet way into the cancel flow). Resubscribe is the main action. Follows the "Unsub flow"
 * FigJam board; the look is Jesse's unsubscribe page, built from AuthScreen. Client state only:
 * saving just shows its result.
 */

export type EmailScreen = "preferences" | "unsubscribed";

export interface EmailFlowStart {
  screen: EmailScreen;
  tierId: string;
}

const SpacedAction = styled.div`
  display: flex;
  flex-direction: column;
  padding-top: var(--space-2);
`;

export function UnsubscribeFlow({ start }: { start: EmailFlowStart }) {
  return (
    <AppToastProvider>
      <Flow start={start} />
    </AppToastProvider>
  );
}

function Flow({ start }: { start: EmailFlowStart }) {
  const router = useRouter();
  const { toast } = useToast();
  const tier = tierById(start.tierId);
  // From the member's record, never the URL.
  const isMember = demoMember.isMember;

  const [screen, setScreen] = useState<EmailScreen>(start.screen);
  // Stored with the unsubscribe; kept if they resubscribe and come back.
  const [reason, setReason] = useState<EmailReason | null>(null);

  useFocusHeadingOn(screen);

  /** The back arrow, top left on every screen but the first: one screen back. */
  const back = screen === "preferences" ? undefined : () => setScreen("preferences");

  function resubscribe() {
    setScreen("preferences");
    toast({ title: copy.resubscribed });
  }

  if (screen === "unsubscribed") {
    return (
      <Template
        onBack={back}
        backLabel={copy.back}
        screenKey="unsubscribed" order={1}
        heading={copy.unsubscribed}
        // After unsubscribing, members hear what didn't change: their membership is still active.
        line={isMember && copy.emails.membership(tier.name, formatDate(demoMember.renewsOn))}
        actions={
          <>
            {/* The main action: undoing a mistake is more likely than cancelling a membership. */}
            <Button type="button" $size="lg" onClick={resubscribe}>
              {copy.resubscribe}
            </Button>
            {/* They chose to cancel, so the cancel flow opens at "Before you go". Quiet on purpose. */}
            {isMember && (
              <Button type="button" $variant="ghost" onClick={() => router.push("/design/cancel-membership?step=reasons")}>
                {copy.cancelMembership}
              </Button>
            )}
          </>
        }
      />
    );
  }

  return (
    <Template
      screenKey="preferences" order={0}
      heading={copy.emails.heading}
      actions={
        // A little further from the survey than the usual gap, so it reads as the page's one action.
        <SpacedAction>
          <Button type="button" $size="lg" onClick={() => setScreen("unsubscribed")}>
            {copy.emails.unsubscribe}
          </Button>
        </SpacedAction>
      }
    >
      <Options
        id="unsubscribe-reason"
        question={copy.emails.question}
        options={emailReasons.map((r) => ({ value: r, label: copy.emails.reasons[r] }))}
        value={reason}
        onChange={setReason}
      />
    </Template>
  );
}
