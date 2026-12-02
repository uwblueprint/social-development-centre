"use client";

import { useActionState } from "react";
import { CircleAlert, CircleCheck, CreditCard, ExternalLink, Link2Off, PauseCircle } from "lucide-react";
import { styled } from "next-yak";
import { Icon } from "@/components/ui/Icon";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { AuthActions, AuthColumn, AuthHeading, AuthScreen, Footnote, FormError, IconWell, LinkButton, SdcLogo } from "@/features/auth/AuthScreen";
import { idleState, type ActionState } from "@/lib/forms";
import { updatePaymentCopy as copy } from "./copy";
import type { PaymentUpdateLookup } from "./updateLink";

/**
 * /update-payment/<token>: a member fixes a failed PayPal payment without signing in. PayPal keeps the card,
 * so the page sends them to PayPal's automatic payments to change it. After two failed payments the
 * subscription is paused, and Resume membership turns it back on once they've updated it.
 */
export function UpdatePayment({
  lookup,
  managePaymentsUrl,
  onResume,
}: {
  lookup: PaymentUpdateLookup;
  managePaymentsUrl: string;
  onResume: () => Promise<ActionState>;
}) {
  const [state, formAction] = useActionState(() => onResume(), idleState);

  if (state.status === "success") return <Screen icon={CircleCheck} tone="brand" {...copy.resumed} />;
  if (lookup.status === "unknown") return <Screen icon={Link2Off} tone="neutral" {...copy.unknown} />;
  if (lookup.status === "unread") return <Screen icon={CircleAlert} tone="neutral" {...copy.unread} />;
  if (lookup.payment === "active") return <Screen icon={CircleCheck} tone="brand" {...copy.active} />;
  if (lookup.payment === "ended") return <Screen icon={CircleAlert} tone="neutral" {...copy.ended} />;

  const suspended = lookup.payment === "suspended";
  const text = suspended ? copy.suspended : copy.problem;
  return (
    <Screen icon={suspended ? PauseCircle : CreditCard} tone="warning" title={text.title} description={`${copy.greeting(lookup.firstName)}\n${text.description}`}>
      <AuthActions>
        <LinkButton href={managePaymentsUrl} target="_blank" rel="noreferrer" $variant={suspended ? "outline" : "primary"}>
          <ButtonLabel>
            {copy.openPayPal}
            <Icon icon={ExternalLink} size={16} />
          </ButtonLabel>
        </LinkButton>
        <Footnote>{copy.payPalHint}</Footnote>
        {suspended && (
          <form action={formAction}>
            <SubmitButton $size="lg">{copy.resume}</SubmitButton>
          </form>
        )}
        {state.status === "error" && state.message && (
          <FormError role="alert">
            <Icon icon={CircleAlert} size={16} />
            {state.message}
          </FormError>
        )}
      </AuthActions>
    </Screen>
  );
}

function Screen({
  icon,
  tone,
  title,
  description,
  children,
}: {
  icon: typeof CreditCard;
  tone: "brand" | "neutral" | "warning";
  title: string;
  description: string;
  children?: React.ReactNode;
}) {
  return (
    <AuthScreen>
      <AuthColumn>
        <SdcLogo />
        <IconWell icon={icon} tone={tone} />
        <AuthHeading title={title} description={description} />
        {children}
      </AuthColumn>
    </AuthScreen>
  );
}

/* The external-link icon follows the words, inside the link's own label. */
const ButtonLabel = styled.span`
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
`;
