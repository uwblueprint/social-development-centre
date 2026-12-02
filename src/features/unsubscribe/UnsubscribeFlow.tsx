"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { styled } from "next-yak";
import { Button } from "@/components/ui/Button";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { AppToastProvider, useToast } from "@/components/ui/Toast";
import type { SubscriptionState } from "./actions";
import { unsubscribeCopy as copy } from "./copy";
import { Note, Options, Template, useFocusHeadingOn } from "./parts";
import { emailReasons, type EmailReason } from "./reasons";

/*
 * The email flow: footer link 1 in every SDC email. "Unsubscribe from SDC emails" (optionally asking
 * why), then, after "Unsubscribe", the unsubscribed page: members hear their membership is still
 * active, and Resubscribe is the main action. Follows the "Unsub flow" FigJam board; the look is
 * Jesse's unsubscribe page, built from AuthScreen.
 *
 * Used twice: the real page (src/app/unsubscribe/[token]) with server actions, and the design screen
 * (src/app/design/unsubscribe) with demo actions and the State lab.
 */

export type EmailScreen = "preferences" | "unsubscribed" | "broken";

/** What the page knows about the person behind the link. */
export interface UnsubscribePerson {
  unsubscribed: boolean;
  /** Null for someone who isn't a member. */
  membership: {
    /** Null when the membership has no tier (added by hand before tiers). */
    tierName: string | null;
    /** "April 15, 2027", or null when nothing will renew it (no active PayPal subscription). */
    renewsOn: string | null;
  } | null;
}

export interface UnsubscribeFlowProps {
  initialScreen: EmailScreen;
  /** Null when the record couldn't be read: the page says nothing about a membership. */
  person: UnsubscribePerson | null;
  onUnsubscribe: (reason: EmailReason | null) => Promise<SubscriptionState>;
  onResubscribe: () => Promise<SubscriptionState>;
  /** "Mind telling us why you are unsubscribing?". Off until the answer can be stored. */
  askReason?: boolean;
  /** Where "Cancel membership" goes (members only). Left out, the button is hidden. */
  cancelHref?: string;
  /** The design: the back arrow on every screen after the first, even when the page opened there. */
  alwaysBack?: boolean;
}

const ButtonRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
`;

const SpacedForm = styled.form`
  display: flex;
  flex-direction: column;
  padding-top: var(--space-2);
`;

export function UnsubscribeFlow(props: UnsubscribeFlowProps) {
  return (
    <AppToastProvider>
      <Flow {...props} />
    </AppToastProvider>
  );
}

function Flow({ initialScreen, person, onUnsubscribe, onResubscribe, askReason, cancelHref, alwaysBack }: UnsubscribeFlowProps) {
  const router = useRouter();
  const { toast } = useToast();
  const membership = person?.membership ?? null;

  const [screen, setScreen] = useState<EmailScreen>(initialScreen);
  // Someone who opened the page already unsubscribed never saw the first page, so there's no "back" to it.
  const [openedUnsubscribed, setOpenedUnsubscribed] = useState(initialScreen === "unsubscribed");
  const [reason, setReason] = useState<EmailReason | null>(null);

  useFocusHeadingOn(screen);

  /** The back arrow, top left on the unsubscribed page: one screen back. */
  const back = screen === "unsubscribed" && (alwaysBack || !openedUnsubscribed) ? () => setScreen("preferences") : undefined;

  /** True when it worked. A link that isn't anyone's moves to "This link doesn't work"; a failure is a toast. */
  function handle(result: SubscriptionState): boolean {
    if (result.status === "success") return true;
    if (result.data?.brokenLink) setScreen("broken");
    else toast({ title: result.message ?? copy.unsubscribeFailed, tone: "danger" });
    return false;
  }

  async function unsubscribe() {
    if (handle(await onUnsubscribe(askReason ? reason : null))) setScreen("unsubscribed");
  }

  async function resubscribe() {
    if (!handle(await onResubscribe())) return;
    setOpenedUnsubscribed(false);
    setScreen("preferences");
    toast({ title: copy.resubscribed });
  }

  if (screen === "broken") {
    return (
      <Template screenKey="broken" order={0} heading={copy.brokenLink.heading} line={copy.brokenLink.line}>
        <Note>{copy.brokenLink.help}</Note>
      </Template>
    );
  }

  if (screen === "unsubscribed") {
    return (
      <Template
        onBack={back}
        backLabel={copy.back}
        screenKey="unsubscribed"
        order={1}
        heading={copy.unsubscribed}
        // Emails stop, for everyone. Then members hear what didn't change: their membership is still active.
        line={
          <>
            {copy.emails.stopped}
            {membership && <> {copy.emails.membership(membership.tierName, membership.renewsOn)}</>}
          </>
        }
        // Side by side: Resubscribe primary, Cancel membership secondary (Shallot; PM, 27 Nov). Undoing a
        // mistake is more likely than cancelling a membership.
        actions={
          <ButtonRow>
            <form action={resubscribe}>
              <SubmitButton $size="lg">{copy.resubscribe}</SubmitButton>
            </form>
            {/* They chose to cancel, so the cancel flow opens at "Before you go". */}
            {membership && cancelHref && (
              <Button type="button" $variant="secondary" $size="lg" onClick={() => router.push(cancelHref)}>
                {copy.cancelMembership}
              </Button>
            )}
          </ButtonRow>
        }
      />
    );
  }

  return (
    <Template
      screenKey="preferences"
      order={0}
      heading={copy.emails.heading}
      actions={
        // A little further from the survey than the usual gap, so it reads as the page's one action.
        <SpacedForm action={unsubscribe}>
          <SubmitButton $size="lg">{copy.emails.unsubscribe}</SubmitButton>
        </SpacedForm>
      }
    >
      {askReason && (
        <Options
          id="unsubscribe-reason"
          question={copy.emails.question}
          options={emailReasons.map((r) => ({ value: r, label: copy.emails.reasons[r] }))}
          value={reason}
          onChange={setReason}
        />
      )}
    </Template>
  );
}
