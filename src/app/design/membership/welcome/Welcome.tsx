"use client";

import * as React from "react";
import { styled } from "next-yak";
import { Check, CircleCheck, Copy } from "lucide-react";
import type { ShownItem } from "@/features/join-page/JoinContent";
import { DEFAULT_JOIN_PAGE } from "@/features/join-page/model";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/Input";
import { VisuallyHidden } from "@/components/ui/internal";
import { Separator } from "@/components/ui/Separator";
import { AppToastProvider, useToast } from "@/components/ui/Toast";
import { celebrate } from "@/lib/celebrate";
import { Lanyard } from "./Lanyard";
import { MemberCard } from "./MemberCard";
import { useSavedDetails } from "../checkout";
import { dollars, offeredTiers, type JoinTier } from "../plans";

/*
 * The thank-you page PayPal returns them to once they've paid: welcome, what they paid, what happens
 * next, and their own link to invite others. Placeholder content.
 */

/* The content, to the right of the photo panel: centred in its column, 560px at most. */
/* The content on the left, their membership card on its lanyard in a column on the right; stacked on smaller screens. */
const Page = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 560px) minmax(0, 320px);
  justify-content: center;
  align-items: start;
  gap: var(--space-8);
  min-height: 100vh;
  padding: var(--space-8) var(--space-6);

  @media (max-width: 959px) {
    grid-template-columns: minmax(0, 560px);
    gap: var(--space-7);
  }
  @media (max-width: 599px) {
    padding: var(--space-6) var(--space-4) var(--space-7);
  }
`;

const Wide = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-6);
  width: 100%;
`;

/*
 * The card's column. It reaches up past the page's top padding so the lanyard hangs from the top edge of
 * the window, and stays put while the content scrolls.
 */
const CardColumn = styled.aside`
  position: sticky;
  top: 0;
  margin-top: calc(var(--space-8) * -1);
  display: flex;
  justify-content: center;

  @media (max-width: 959px) {
    position: static;
    margin-top: 0;
  }
`;

/** The month they joined, e.g. "Nov 2026". */
const SINCE = new Intl.DateTimeFormat("en-CA", { month: "short", year: "numeric" });

/* More room above the title than below it (PM, 28 Nov): 16px from the check, 8px to the line under it. */
const Head = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-2);

  & > svg {
    margin-bottom: var(--space-2);
    color: var(--color-success);
  }
`;

const Title = styled.h1`
  margin: 0;
  font-size: var(--text-xl);
  font-weight: var(--weight-medium);
  line-height: var(--leading-heading);
  color: var(--color-text);
`;

const Lede = styled.p`
  margin: 0;
  font-size: var(--text-md);
  line-height: var(--leading-body);
  color: var(--color-text-muted);
`;

const Summary = styled.dl`
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: var(--space-2) var(--space-3);
  margin: 0;
  padding: var(--space-4);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  font-size: var(--text-sm);

  & dt {
    color: var(--color-text-muted);
  }
  & dd {
    margin: 0;
    color: var(--color-text);
  }
`;

const SectionTitle = styled.h2`
  margin: 0 0 var(--space-3);
  font-size: var(--text-lg);
  font-weight: var(--weight-medium);
  line-height: var(--leading-heading);
  color: var(--color-text);
`;

/* A line under a section heading: pulled up close to it, with room before what follows. */
const SectionLede = styled.p`
  margin: calc(var(--space-2) * -1) 0 var(--space-4);
  font-size: var(--text-sm);
  line-height: var(--leading-ui);
  color: var(--color-text-muted);
`;

const NextSteps = styled.ol`
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  margin: 0;
  padding: 0;
  list-style: none;
`;

/* The icon circle centres on the step's text (title and description as one block), however many lines it wraps to. */
const NextStep = styled.li`
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: var(--space-3);
  font-size: var(--text-sm);
  line-height: var(--leading-ui);
  color: var(--color-text-muted);

  & > span:first-child {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    border-radius: var(--radius-full);
    background: var(--color-mention-subtle);
    color: var(--color-mention);
  }
  /* 2px under the title, so it and its description read as two lines (PM, 28 Nov). No 2px token: half of --space-1. */
  & strong {
    display: block;
    margin-bottom: calc(var(--space-1) / 2);
    font-weight: var(--weight-medium);
    color: var(--color-text);
  }
`;

/*
 * Copy link sits beside the link's field, so it matches the field: the field's height (--control-height,
 * which is for controls that sit beside one) and its border, darkening on hover the way the field does (PM, 28 Nov).
 */
const CopyButton = styled(Button)`
  height: var(--control-height);
  border-color: var(--color-border-strong);

  &:hover:not(:disabled):not([aria-disabled="true"]) {
    border-color: var(--color-text-muted);
  }

  /* Just copied: light green with a check, for COPIED_MS, then back. */
  &[data-copied],
  &[data-copied]:hover:not(:disabled):not([aria-disabled="true"]) {
    background: var(--color-success-subtle);
    border-color: var(--color-success-border);
    color: var(--color-success);
  }
`;

/*
 * Both labels share one grid cell and the hidden one keeps its space, so the button is always as wide as
 * "Copy link" and doesn't jump when it says "Copied".
 */
const CopyLabels = styled.span`
  display: grid;

  & > span {
    grid-area: 1 / 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-2);
  }
  & > span[aria-hidden="true"] {
    visibility: hidden;
  }
`;

/** How long the button says "Copied" before it goes back (PM, 28 Nov). */
const COPIED_MS = 3000;

const ShareRow = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: var(--space-2);

  @media (max-width: 399px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

const SHARE_LINK = "sdcwr.org/join?ref=placeholder";

/** Today's first step, which names the email they gave; an edited step shows as written. */
const EMAIL_STEP = DEFAULT_JOIN_PAGE.steps[0].description;

type WelcomeProps = {
  planId?: string;
  /** Their tier as stored, shown instead of looking planId up among the tiers offered now. */
  tier?: { name: string; price: number };
  /**
   * They supported gifted memberships. The real page reads this and the amount from the stored subscription,
   * never from the link.
   */
  gift?: boolean;
  steps: ShownItem[];
  /** The published tiers (get_join_page). */
  tiers: JoinTier[];
  /** When PayPal charges next. A placeholder without it; null leaves the row out (PayPal gave no date). */
  renews?: string | null;
  /** The month their membership began, e.g. "Nov 2026". This month without it. */
  since?: string;
  /** Their link to share. A placeholder without it; null leaves the section out (there's no such link yet). */
  referLink?: string | null;
};

export function Welcome(props: WelcomeProps) {
  return (
    <AppToastProvider>
      <WelcomeBody {...props} />
    </AppToastProvider>
  );
}

function WelcomeBody({
  planId,
  tier,
  gift = false,
  steps,
  tiers: published,
  renews = "Placeholder date",
  since,
  referLink = SHARE_LINK,
}: WelcomeProps) {
  const { toast } = useToast();
  const person = useSavedDetails();
  const tiers = offeredTiers(published);
  const plan = tier ?? tiers.find((p) => p.id === planId) ?? tiers[0];

  // Copy link turns into "Copied" (light green, with a check) for COPIED_MS, then goes back.
  const [copied, setCopied] = React.useState(false);
  React.useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);
  // Only says "Copied" once it really is; a blocked clipboard says how to get it instead (as Settings does).
  const copyLink = () =>
    Promise.resolve(navigator.clipboard?.writeText(referLink ?? "") ?? Promise.reject())
      .then(() => setCopied(true))
      .catch(() => toast({ title: "Couldn’t copy. Select the link and copy it yourself." }));

  // They've just paid and become a member: one burst of confetti as the page opens (the app's shared
  // celebration, in token colours; skipped for people who ask for reduced motion).
  React.useEffect(() => {
    celebrate();
  }, []);

  return (
    <Page data-design-public="">
      <Wide>
        <Head>
          <Icon icon={CircleCheck} size={32} />
          <Title>Welcome to SDC{person.firstName ? `, ${person.firstName}` : ""}!</Title>
          <Lede>Your payment has been processed, thank you for joining!</Lede>
        </Head>

        <Summary>
          <dt>Membership</dt>
          <dd>{plan.name}</dd>
          {gift && (
            <>
              <dt>Gifted memberships</dt>
              <dd>{dollars(plan.price)}</dd>
            </>
          )}
          <dt>Paid with PayPal</dt>
          <dd>{dollars(gift ? plan.price * 2 : plan.price)}</dd>
          {renews !== null && (
            <>
              <dt>Renews</dt>
              <dd>{renews}</dd>
            </>
          )}
        </Summary>

        {/* The join page's steps (Signup links › Join page). With none, the section is left out. */}
        {steps.length > 0 && (
          <>
            <section aria-labelledby="next-steps">
              <SectionTitle id="next-steps">What happens next</SectionTitle>
              <NextSteps>
                {steps.map((step) => (
                  <NextStep key={step.id}>
                    <span>{step.icon}</span>
                    <span>
                      <strong>{step.name}</strong>
                      {step.description === EMAIL_STEP ? `We sent your receipt to ${person.email || "your email address"}.` : step.description}
                    </span>
                  </NextStep>
                ))}
              </NextSteps>
            </section>

            {referLink !== null && <Separator />}
          </>
        )}

        {referLink !== null && (
        <section aria-labelledby="share">
          <SectionTitle id="share">Know someone who&rsquo;d join?</SectionTitle>
          <SectionLede>Share this invite link to them</SectionLede>
          <Field label="Referral link">
            {(p) => (
              <ShareRow>
                <Input {...p} readOnly value={referLink ?? ""} />
                <CopyButton type="button" $variant="outline" data-copied={copied ? "" : undefined} onClick={copyLink}>
                  <CopyLabels>
                    <span aria-hidden={copied ? "true" : undefined}>
                      <Icon icon={Copy} />
                      Copy link
                    </span>
                    <span aria-hidden={copied ? undefined : "true"}>
                      <Icon icon={Check} />
                      Copied
                    </span>
                  </CopyLabels>
                </CopyButton>
                {/* Says it out loud too: the button's own label changing isn't always announced. */}
                <VisuallyHidden role="status">{copied ? "Link copied" : ""}</VisuallyHidden>
              </ShareRow>
            )}
          </Field>
        </section>
        )}
      </Wide>
      <CardColumn aria-label="Your membership card">
        {/* Their membership card on a lanyard: grab it and pull, and it springs back. */}
        <Lanyard>
          <MemberCard
            name={[person.firstName, person.lastName].filter(Boolean).join(" ") || "New member"}
            tier={plan.name}
            since={since ?? SINCE.format(new Date())}
          />
        </Lanyard>
      </CardColumn>
    </Page>
  );
}
