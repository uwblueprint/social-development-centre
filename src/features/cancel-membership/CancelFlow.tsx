"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { AppToastProvider, useToast } from "@/components/ui/Toast";
import type { SubscriptionState } from "@/features/unsubscribe/actions";
import { unsubscribeCopy as shared } from "@/features/unsubscribe/copy";
import { InlineLink, Lead, Note, Options, PhotoCard, Template, useFocusHeadingOn } from "@/features/unsubscribe/parts";
import type { UnsubscribePerson } from "@/features/unsubscribe/UnsubscribeFlow";
import { cancelCopy as copy } from "./copy";
import type { CancelLookup } from "./load";
import { membershipReasons, type MembershipReason } from "./reasons";
import sdcPhoto from "./sdc-photo.jpg";

const URL_STEPS = ["reasons", "offer", "confirm", "unsubscribed", "kept"] as const;
type UrlStep = (typeof URL_STEPS)[number];
type Step = UrlStep | "cancelled" | "broken";
const ORDER: Record<Step, number> = { reasons: 0, offer: 1, confirm: 2, unsubscribed: 3, kept: 3, cancelled: 3, broken: 3 };

const isUrlStep = (s: string | null): s is UrlStep => URL_STEPS.includes(s as UrlStep);
const isReason = (s: string | null): s is MembershipReason => membershipReasons.includes(s as MembershipReason);

export interface CancelFlowProps {
  lookup: CancelLookup;
  /** The same person's email state and membership, from the unsubscribe page's lookup. Null when it couldn't be read. */
  person: UnsubscribePerson | null;
  /** The server action, with the token already bound. The reason is the chosen answer's words. */
  onCancel: (reason?: string) => Promise<"cancelled" | "unknown" | "failed">;
  onUnsubscribe: () => Promise<SubscriptionState>;
  onResubscribe: () => Promise<SubscriptionState>;
}

/**
 * Cancel membership, from the link in SDC's emails: why (optional), the "too many emails" offer, confirm,
 * done. Opening it changes nothing; Confirm cancellation or Unsubscribe from emails does. From the design
 * in src/app/design/cancel-membership, without the lower-tier offer, which has no backend yet.
 */
export function CancelFlow(props: CancelFlowProps) {
  return (
    <AppToastProvider>
      <Flow {...props} />
    </AppToastProvider>
  );
}

function Flow({ lookup, person, onCancel, onUnsubscribe, onResubscribe }: CancelFlowProps) {
  const { toast } = useToast();
  const params = useSearchParams();
  const membership = lookup.status === "found" ? lookup.membership : null;

  const [reason, setReason] = useState<MembershipReason | null>(() => {
    const r = params.get("reason");
    return isReason(r) ? r : null;
  });
  const [ended, setEnded] = useState<"cancelled" | "broken" | null>(
    lookup.status === "unknown" ? "broken" : lookup.status === "found" && !lookup.member ? "cancelled" : null,
  );
  const [emailsOff, setEmailsOff] = useState(person?.unsubscribed ?? false);
  const [resubscribed, setResubscribed] = useState(false);

  const hasOffer = reason === "emails" && !person?.unsubscribed;
  const urlStep = params.get("step");
  let step: Step = ended ?? (isUrlStep(urlStep) ? urlStep : "reasons");
  if ((step === "offer" && !hasOffer) || (step === "unsubscribed" && !emailsOff && !resubscribed)) step = "reasons";

  useFocusHeadingOn(`${step}:${resubscribed}`);

  const depth = (): number => window.history.state?.cancelDepth ?? 0;

  function withStep(next: UrlStep) {
    const query = new URLSearchParams(params);
    query.set("step", next);
    if (reason) query.set("reason", reason);
    else query.delete("reason");
    return `?${query}`;
  }

  function go(next: UrlStep) {
    setResubscribed(false);
    window.history.pushState({ cancelDepth: depth() + 1 }, "", withStep(next));
  }

  const previous: Partial<Record<Step, UrlStep>> = { offer: "reasons", confirm: hasOffer ? "offer" : "reasons" };
  const to = previous[step];
  const back = to
    ? () => {
        if (depth() > 0) window.history.back();
        else window.history.replaceState(null, "", withStep(to));
      }
    : undefined;

  async function cancel() {
    const result = await onCancel(reason ? copy.reasons.options[reason] : undefined).catch(() => "failed" as const);
    if (result === "failed") toast({ title: copy.confirm.failed, tone: "danger" });
    else setEnded(result === "unknown" ? "broken" : "cancelled");
  }

  async function change(action: () => Promise<SubscriptionState>, failed: string): Promise<boolean> {
    const result = await action().catch(() => ({ status: "error", message: failed }) as SubscriptionState);
    if (result.status === "success") return true;
    if (result.data?.brokenLink) setEnded("broken");
    else toast({ title: result.message ?? failed, tone: "danger" });
    return false;
  }

  async function unsubscribe() {
    if (!(await change(onUnsubscribe, shared.unsubscribeFailed))) return;
    setEmailsOff(true);
    go("unsubscribed");
  }

  async function resubscribe() {
    if (!(await change(onResubscribe, shared.resubscribeFailed))) return;
    setEmailsOff(false);
    setResubscribed(true);
  }

  const frame = (n: number) => ({ frame: copy.flowName, progress: { step: n, total: 3, label: copy.progressLabel } });
  const keep = (
    <Button type="button" $variant="outline" onClick={() => go("kept")}>
      {copy.keepMembership}
    </Button>
  );

  switch (step) {
    case "broken":
      return (
        <Template screenKey={step} order={ORDER[step]} heading={shared.brokenLink.heading} line={copy.brokenLink.line}>
          <Note>{copy.brokenLink.help}</Note>
        </Template>
      );

    case "reasons":
      return (
        <Template
          {...frame(1)}
          screenKey={step}
          order={ORDER[step]}
          heading={copy.reasons.heading}
          footer={
            <>
              {keep}
              <Button type="button" onClick={() => go(hasOffer ? "offer" : "confirm")}>
                {copy.reasons.continue}
              </Button>
            </>
          }
        >
          <Options
            id="cancel-question"
            question={copy.reasons.question}
            value={reason}
            onChange={setReason}
            options={membershipReasons.map((r) => ({ value: r, label: copy.reasons.options[r] }))}
          />
        </Template>
      );

    case "offer":
      return (
        <Template
          {...frame(2)}
          onBack={back}
          backLabel={shared.back}
          screenKey="offer-emails"
          order={ORDER[step]}
          heading={copy.offer.emails.heading}
          line={copy.offer.emails.line}
          lineAction={
            <form action={unsubscribe}>
              <SubmitButton>{copy.offer.emails.action}</SubmitButton>
            </form>
          }
          footer={
            <>
              {keep}
              <Button type="button" $variant="danger-outline" onClick={() => go("confirm")}>
                {copy.offer.continueToCancel}
              </Button>
            </>
          }
        />
      );

    case "confirm":
      return (
        <Template
          {...frame(3)}
          onBack={back}
          backLabel={shared.back}
          screenKey={step}
          order={ORDER[step]}
          heading={copy.confirm.heading}
          line={copy.confirm.whatEnds}
          footer={
            <>
              {keep}
              <form action={cancel}>
                <SubmitButton>{copy.confirm.confirm}</SubmitButton>
              </form>
            </>
          }
        />
      );

    case "unsubscribed":
      return (
        <Template
          emoji={resubscribed ? undefined : copy.emoji.unsubscribed}
          screenKey={step}
          order={ORDER[step]}
          heading={resubscribed ? copy.resubscribed : shared.unsubscribed}
          line={person?.membership && shared.emails.membership(person.membership.tierName, person.membership.renewsOn)}
          undo={
            !resubscribed && (
              <>
                <Note>{shared.undoUnsubscribe}</Note>
                <form action={resubscribe}>
                  <SubmitButton $variant="ghost">{shared.resubscribe}</SubmitButton>
                </form>
              </>
            )
          }
        />
      );

    case "kept":
      return <Template check confetti screenKey={step} order={ORDER[step]} heading={copy.active.heading} line={copy.active.thanks} />;

    case "cancelled":
      return (
        <Template screenKey={step} order={ORDER[step]} heading={copy.cancelled.heading}>
          <PhotoCard photo={sdcPhoto} title={copy.cancelled.overlay}>
            {/* How long they've been a member: years, or months under a year. Under a month, it isn't said. */}
            <Lead>
              {copy.cancelled.sorry}
              {membership && membership.months >= 1 && (
                <>
                  {" "}
                  {copy.cancelled.membership(
                    membership.since,
                    copy.cancelled.length(Math.floor(membership.months / 12), membership.months),
                    lookup.status === "found" && !lookup.member ? membership.until : undefined,
                  )}
                </>
              )}
            </Lead>
            <Lead>{copy.cancelled.thanks(<InlineLink href="/join">{copy.cancelled.rejoinLink}</InlineLink>)}</Lead>
          </PhotoCard>
        </Template>
      );
  }
}
