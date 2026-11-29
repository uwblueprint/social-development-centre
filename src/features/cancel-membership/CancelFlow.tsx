"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { AppToastProvider, useToast } from "@/components/ui/Toast";
import { unsubscribeCopy as shared } from "@/features/unsubscribe/copy";
import { Lead, Note, Options, PhotoCard, Template, useFocusHeadingOn } from "@/features/unsubscribe/parts";
import { cancelCopy as copy } from "./copy";
import type { CancelLookup } from "./load";
import { membershipReasons, type MembershipReason } from "./reasons";
import sdcPhoto from "./sdc-photo.jpg";

type Step = "reasons" | "confirm" | "kept" | "cancelled" | "broken";
const ORDER: Record<Step, number> = { reasons: 0, confirm: 1, kept: 2, cancelled: 2, broken: 2 };

export interface CancelFlowProps {
  lookup: CancelLookup;
  /** The server action, with the token already bound. The reason is the chosen answer's words. */
  onCancel: (reason?: string) => Promise<"cancelled" | "unknown" | "failed">;
}

/**
 * Cancel membership, from the link in SDC's emails: why (optional), confirm, done. Opening it changes
 * nothing; Confirm cancellation does. From the design in src/app/design/cancel-membership, without its
 * retention offers (unsubscribe instead, a lower tier), which have no backend yet.
 */
export function CancelFlow(props: CancelFlowProps) {
  return (
    <AppToastProvider>
      <Flow {...props} />
    </AppToastProvider>
  );
}

function Flow({ lookup, onCancel }: CancelFlowProps) {
  const { toast } = useToast();
  // As the page opened: cancelling reloads `lookup` with no membership, and the last page still names its dates.
  const [membership] = useState(lookup.status === "found" ? lookup.membership : null);
  const [step, setStep] = useState<Step>(
    lookup.status === "unknown" ? "broken" : lookup.status === "found" && !membership ? "cancelled" : "reasons",
  );
  const [reason, setReason] = useState<MembershipReason | null>(null);

  useFocusHeadingOn(step);

  async function cancel() {
    const result = await onCancel(reason ? copy.reasons.options[reason] : undefined);
    if (result === "failed") toast({ title: copy.confirm.failed, tone: "danger" });
    else setStep(result === "unknown" ? "broken" : "cancelled");
  }

  const frame = (n: number) => ({ frame: copy.flowName, progress: { step: n, total: 2, label: copy.progressLabel } });
  const keep = (
    <Button type="button" $variant="outline" onClick={() => setStep("kept")}>
      {copy.keepMembership}
    </Button>
  );

  switch (step) {
    case "broken":
      return (
        <Template screenKey={step} order={ORDER[step]} heading={shared.brokenLink.heading} line={shared.brokenLink.line}>
          <Note>{shared.brokenLink.help}</Note>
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
              <Button type="button" onClick={() => setStep("confirm")}>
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

    case "confirm":
      return (
        <Template
          {...frame(2)}
          onBack={() => setStep("reasons")}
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

    case "kept":
      return <Template check confetti screenKey={step} order={ORDER[step]} heading={copy.active.heading} line={copy.active.thanks} />;

    case "cancelled":
      return (
        <Template screenKey={step} order={ORDER[step]} heading={copy.cancelled.heading}>
          <PhotoCard photo={sdcPhoto} title={copy.cancelled.overlay}>
            {membership && (
              <Lead>
                {copy.cancelled.membership(
                  membership.since,
                  membership.until,
                  copy.cancelled.length(Math.floor(membership.months / 12), membership.months),
                )}
              </Lead>
            )}
            <Lead>{copy.cancelled.thanks(copy.cancelled.rejoinLink)}</Lead>
          </PhotoCard>
        </Template>
      );
  }
}
