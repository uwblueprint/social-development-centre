"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { AppToastProvider, useToast } from "@/components/ui/Toast";
import type { SubscriptionState } from "@/features/unsubscribe/actions";
import { unsubscribeCopy as shared } from "@/features/unsubscribe/copy";
import {
  InfoPanel,
  InlineLink,
  Lead,
  Note,
  OfferCard,
  OfferPair,
  Options,
  PhotoCard,
  Stack,
  Template,
  useFocusHeadingOn,
} from "@/features/unsubscribe/parts";
import type { UnsubscribePerson } from "@/features/unsubscribe/UnsubscribeFlow";
import { cancelCopy as copy } from "./copy";
import type { CancelLookup } from "./load";
import type { PayLessOffer } from "./payLess";
import { membershipReasons, type MembershipReason } from "./reasons";
import sdcPhoto from "./sdc-photo.jpg";

const URL_STEPS = ["reasons", "offer", "plan", "confirm", "unsubscribed", "switched", "kept"] as const;
type UrlStep = (typeof URL_STEPS)[number];
type Step = UrlStep | "cancelled" | "broken";
const ORDER: Record<Step, number> = { reasons: 0, offer: 1, plan: 2, confirm: 3, unsubscribed: 4, switched: 4, kept: 4, cancelled: 4, broken: 4 };

const LEAVING_MS = 10_000;

const isUrlStep = (s: string | null): s is UrlStep => URL_STEPS.includes(s as UrlStep);
const isReason = (s: string | null): s is MembershipReason => membershipReasons.includes(s as MembershipReason);

export interface CancelFlowProps {
  lookup: CancelLookup;
  /** The same person's email state and membership, from the unsubscribe page's lookup. Null when it couldn't be read. */
  person: UnsubscribePerson | null;
  payLess: PayLessOffer | null;
  /** The server action, with the token already bound. The reason is the chosen answer's words. */
  onCancel: (reason?: string) => Promise<"cancelled" | "unknown" | "failed">;
  onUnsubscribe: () => Promise<SubscriptionState>;
  onResubscribe: () => Promise<SubscriptionState>;
  onSwitch: (tierId: string) => Promise<{ url: string } | { error: string }>;
}

/**
 * Cancel membership, from the link in SDC's emails: why (optional), an offer for that answer ("too many emails":
 * unsubscribe instead; "too expensive": the next tier down, approved in PayPal), confirm, done. Opening it changes
 * nothing. From the design in src/app/design/cancel-membership.
 */
export function CancelFlow(props: CancelFlowProps) {
  return (
    <AppToastProvider>
      <Flow {...props} />
    </AppToastProvider>
  );
}

function Flow({ lookup, person, payLess, onCancel, onUnsubscribe, onResubscribe, onSwitch }: CancelFlowProps) {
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

  const lower = reason === "budget" ? (payLess?.lower ?? null) : null;
  const hasOffer = (reason === "emails" && !person?.unsubscribed) || lower !== null;
  const urlStep = params.get("step");
  let step: Step = ended ?? (isUrlStep(urlStep) ? urlStep : "reasons");
  const notConfirmed = step === "switched" && !payLess?.switched && lower !== null;
  if (step === "switched" && !payLess?.switched) step = lower ? "offer" : "reasons";
  if ((step === "offer" && !hasOffer) || (step === "plan" && !lower) || (step === "unsubscribed" && !emailsOff && !resubscribed)) step = "reasons";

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

  const previous: Partial<Record<Step, UrlStep>> = { offer: "reasons", plan: "offer", confirm: hasOffer ? "offer" : "reasons" };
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

  async function switchPlan() {
    if (!lower) return;
    const result = await onSwitch(lower.id).catch(() => ({ error: copy.plan.failed }));
    if ("error" in result) {
      toast({ title: result.error, tone: "danger" });
      return;
    }
    window.location.assign(result.url);
    await new Promise((resolve) => setTimeout(resolve, LEAVING_MS));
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
      if (lower && payLess) {
        return (
          <Template
            {...frame(2)}
            onBack={back}
            backLabel={shared.back}
            screenKey="offer-budget"
            order={ORDER[step]}
            heading={copy.offer.budget.heading}
            line={copy.offer.budget.line(payLess.renewsOn)}
            footer={
              <>
                {keep}
                <Button type="button" $variant="danger-outline" onClick={() => go("confirm")}>
                  {copy.offer.continueToCancel}
                </Button>
              </>
            }
          >
            {notConfirmed && <InfoPanel>{copy.offer.budget.notConfirmed}</InfoPanel>}
            <OfferPair>
              <OfferCard
                title={payLess.current.name}
                badge={copy.offer.budget.current}
                subheading={copy.offer.budget.price(payLess.current.price)}
                action={
                  <Button
                    type="button"
                    $variant="outline"
                    aria-label={copy.offer.budget.chooseLabel(payLess.current.name)}
                    onClick={() => go("kept")}
                  >
                    {copy.offer.budget.choose}
                  </Button>
                }
              />
              <OfferCard
                title={lower.name}
                subheading={copy.offer.budget.price(lower.price)}
                action={
                  <Button type="button" aria-label={copy.offer.budget.chooseLabel(lower.name)} onClick={() => go("plan")}>
                    {copy.offer.budget.choose}
                  </Button>
                }
              />
            </OfferPair>
          </Template>
        );
      }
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

    case "plan":
      if (!lower || !payLess) return null;
      return (
        <Template
          {...frame(2)}
          onBack={back}
          backLabel={shared.back}
          screenKey={step}
          order={ORDER[step]}
          heading={copy.plan.heading}
          footer={
            <>
              {keep}
              <form action={switchPlan}>
                <SubmitButton>{copy.plan.confirm}</SubmitButton>
              </form>
            </>
          }
        >
          <InfoPanel>{copy.plan.daysLeft(payLess.daysLeft, payLess.current.name)}</InfoPanel>
          <Stack>
            <Lead>{copy.plan.changeTo(lower.name, payLess.renewsOn, lower.price)}</Lead>
            <Note>{copy.plan.paypalNext}</Note>
          </Stack>
        </Template>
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

    case "switched":
      if (!payLess?.switched) return null;
      return (
        <Template
          emoji={copy.emoji.switched}
          screenKey={step}
          order={ORDER[step]}
          heading={copy.switched.heading(payLess.switched.name)}
          line={copy.switched.body(payLess.renewsOn, payLess.switched.price)}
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
