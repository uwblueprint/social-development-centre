"use client";

import { useActionState } from "react";
import { CircleAlert, CircleCheck, CreditCard, ExternalLink, Link2Off, PauseCircle } from "lucide-react";
import { styled } from "next-yak";
import { Icon } from "@/components/ui/Icon";
import { Label } from "@/components/ui/Label";
import { RadioGroup, RadioGroupOption } from "@/components/ui/RadioGroup";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { AuthActions, AuthColumn, AuthHeading, AuthScreen, Footnote, FormError, IconWell, LinkButton, SdcLogo } from "@/features/auth/AuthScreen";
import { idleState, type ActionState } from "@/lib/forms";
import type { OfferedTier } from "@/features/join-page/model";
import { updatePaymentCopy as copy } from "./copy";
import { formatMoney } from "./types";
import type { PaymentUpdateLookup } from "./updateLink";

/**
 * /update-payment/<token>: a member fixes a failed PayPal payment without signing in. PayPal keeps the card,
 * so the page sends them to PayPal's automatic payments to change it. After two failed payments the
 * subscription is paused, and Resume membership turns it back on once they've updated it. Someone who paid
 * without a PayPal account has nowhere to change their card, so they can pay again on a new subscription instead.
 */
export function UpdatePayment({
  lookup,
  tiers,
  managePaymentsUrl,
  onResume,
  onPayAgain,
}: {
  lookup: PaymentUpdateLookup;
  /** The memberships offered on the join page, for paying again. */
  tiers: OfferedTier[];
  managePaymentsUrl: string;
  onResume: () => Promise<ActionState>;
  onPayAgain: (prev: ActionState, formData: FormData) => Promise<ActionState>;
}) {
  const [state, formAction] = useActionState(() => onResume(), idleState);

  if (state.status === "success") return <Screen icon={CircleCheck} tone="brand" {...copy.resumed} />;
  if (lookup.status === "unknown") return <Screen icon={Link2Off} tone="neutral" {...copy.unknown} />;
  // No logo: the grey icon is enough for a page that didn't load.
  if (lookup.status === "unread") return <Screen icon={CircleAlert} tone="neutral" logo={false} {...copy.unread} />;
  if (lookup.payment === "active") return <Screen icon={CircleCheck} tone="brand" {...copy.active} />;
  const payAgain = lookup.canPayAgain && tiers.length > 0;
  if (lookup.payment === "ended") {
    if (!payAgain) return <Screen icon={CircleAlert} tone="neutral" {...copy.ended} />;
    return (
      <Screen icon={CreditCard} tone="brand" title={copy.choose.title} description={`${copy.greeting(lookup.firstName)}\n${copy.choose.description}`}>
        <PayAgainForm tiers={tiers} tierId={lookup.tierId} onPayAgain={onPayAgain} submit={copy.choose.submit} />
      </Screen>
    );
  }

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
        <ErrorMessage state={state} />
      </AuthActions>
      {payAgain && (
        <Section aria-labelledby="pay-again-heading">
          <SectionHeading id="pay-again-heading">{copy.payAgain.heading}</SectionHeading>
          <SectionText>{copy.payAgain.description}</SectionText>
          {/* Outline: changing the card in PayPal, above, is the main way. */}
          <PayAgainForm tiers={tiers} tierId={lookup.tierId} onPayAgain={onPayAgain} submit={copy.payAgain.submit} secondary />
        </Section>
      )}
    </Screen>
  );
}

/** Pick a membership (theirs first) and go to PayPal to pay for a new year on a new subscription. */
function PayAgainForm({
  tiers,
  tierId,
  onPayAgain,
  submit,
  secondary = false,
}: {
  tiers: OfferedTier[];
  tierId: string | null;
  onPayAgain: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  submit: string;
  secondary?: boolean;
}) {
  const [state, formAction] = useActionState(onPayAgain, idleState);
  const initial = tiers.some((t) => t.id === tierId) ? tierId! : tiers[0].id;
  return (
    <PayForm action={formAction}>
      <Label id="pay-again-tier">{copy.payAgain.tierLabel}</Label>
      <RadioGroup name="tier" defaultValue={initial} aria-labelledby="pay-again-tier">
        {tiers.map((t) => (
          <RadioGroupOption key={t.id} value={t.id} label={`${t.name}, ${copy.payAgain.perYear(formatMoney(t.price * 100, "CAD"))}`} />
        ))}
      </RadioGroup>
      <SubmitButton $size="lg" $variant={secondary ? "outline" : undefined}>
        {submit}
      </SubmitButton>
      <ErrorMessage state={state} />
    </PayForm>
  );
}

function ErrorMessage({ state }: { state: ActionState }) {
  if (state.status !== "error" || !state.message) return null;
  return (
    <FormError role="alert">
      <Icon icon={CircleAlert} size={16} />
      {state.message}
    </FormError>
  );
}

function Screen({
  icon,
  tone,
  title,
  description,
  logo = true,
  children,
}: {
  icon: typeof CreditCard;
  tone: "brand" | "neutral" | "warning";
  title: string;
  description: string;
  /** The SDC logo over the icon. Off on "We couldn't load this page". */
  logo?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <AuthScreen>
      <AuthColumn>
        {logo && <SdcLogo />}
        <IconWell icon={icon} tone={tone} />
        <AuthHeading title={title} description={description} />
        {children}
      </AuthColumn>
    </AuthScreen>
  );
}

/* "Paid without a PayPal account?": its own part of the page, under a line, below the PayPal steps. */
const Section = styled.section`
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  width: 100%;
  padding-top: var(--space-5);
  border-top: 1px solid var(--color-border);
  text-align: left;
`;

const SectionHeading = styled.h2`
  margin: 0;
  font-size: var(--text-lg);
  font-weight: var(--weight-medium);
  line-height: var(--leading-heading);
  color: var(--color-text);
`;

const SectionText = styled.p`
  margin: 0;
  color: var(--color-text-muted);
`;

const PayForm = styled.form`
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  width: 100%;
  text-align: left;
`;

/* The external-link icon follows the words, inside the link's own label. */
const ButtonLabel = styled.span`
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
`;
