"use client";

import * as React from "react";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { styled } from "next-yak";
import paypalMark from "./paypal-mark.svg";
import { PhotoPanel, Split } from "./PhotoPanel";
import { Clouds } from "./Clouds";
import skyline from "./waterloo-skyline.png";
import { ArrowLeft, ArrowRight, Info, Mail } from "lucide-react";
import type { ShownItem } from "@/features/join-page/JoinContent";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { EmailInput } from "./EmailInput";
import { capitalizeField } from "./typing";
import { saveDetails, useSavedDetails, withChannel, type JoinDetails } from "./checkout";
import { memberCopy } from "@/features/payments/copy";
import { usableEmail } from "@/lib/email";
import { dollars, offeredTiers, referralWelcome, WELCOME, type Channel, type JoinTier } from "./plans";

/**
 * The welcome's heading and opening line. The website's are the join page's content; social keeps its
 * own heading over the subheading; referral and event links keep their personal greeting. The subheading
 * is shown exactly as the admin wrote it, price sentence included (PM, 1 Dec): nothing is added after it.
 */
function welcomeFor(channel: Channel, content: JoinPageProps["content"], referrer?: string) {
  if (channel === "referral" && referrer) return referralWelcome(referrer);
  const lede = content.subheading;
  if (channel === "website") return { title: content.heading, lede };
  if (channel === "social") return { title: WELCOME.social.title, lede };
  return WELCOME[channel];
}

/*
 * Join SDC: a "Why join" welcome, then one page for everything SDC needs: first name, last name, email
 * and the membership tier (a dropdown), then one button that hands over to PayPal to pay. PayPal sends
 * them back to the thank-you page (/design/membership/welcome), or back here with their details kept if
 * they cancel. Placeholder content.
 * It's a public, signed-out page, so `data-design-public` tells the design layout to drop the sidebar
 * block and give it the full width.
 */

type Screen = "why" | "details";

/**
 * The screen is `?step=` in the URL, so the browser's Back and Forward move between them. Without it, the page
 * opens on the welcome, or on the form when PayPal's Cancel sent them back; `?step=why` is only needed then.
 */
function screenFrom(step: string | null, cancelled: boolean): Screen {
  return step === "why" || step === "details" ? step : cancelled ? "details" : "why";
}

/* The form on the left, why join on the right, so the benefits stay in view while they fill it in.
   Stacked on phones, form first. */
const Page = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 440px) minmax(0, 360px);
  justify-content: center;
  align-items: start;
  /* Rows: Back, then the form and the benefits. Columns: form and benefits. */
  gap: var(--space-2) var(--space-8);
  align-content: start;
  flex: 1;
  /* A short bottom: the skyline is fixed behind, so the page only needs to end below the last card. */
  padding: var(--space-8) var(--space-6) var(--space-5);
  /* In front of the skyline, which is fixed to the bottom of the window behind it. */
  position: relative;
  z-index: 1;

  @media (max-width: 799px) {
    grid-template-columns: minmax(0, 440px);
  }
  @media (max-width: 599px) {
    padding: var(--space-6) var(--space-4) var(--space-7);
  }
`;

/* Back sits on its own row above both columns, so the benefits line up with the heading. */
const BackRow = styled.div`
  grid-column: 1 / -1;
`;

/*
 * Back as a quiet text action: no padding, so the arrow lines up with the heading's left edge, and an
 * underline on hover instead of the ghost fill (PM, 28 Nov), like BackLink in Automatic emails.
 */
const BackButton = styled(Button)`
  padding-inline: 0;
  text-underline-offset: 2px;

  &:hover:not(:disabled) {
    background: transparent;
    text-decoration: underline;
  }
`;

/* Top-aligned with the heading, and stays put while the form scrolls. */
const Aside = styled.aside`
  position: sticky;
  top: var(--space-8);

  @media (max-width: 799px) {
    position: static;
    margin-top: var(--space-5);
  }
`;

const DetailsForm = styled.form`
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
  width: 100%;
  max-width: 440px;
`;

/* Back sits just above the heading, top left. */
const StepHead = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-2);
`;

const Title = styled.h1`
  margin: 0;
  font-size: var(--text-xl);
  font-weight: var(--weight-medium);
  line-height: var(--leading-heading);
  color: var(--color-text);

  &:focus {
    outline: none;
  }
`;

/*
 * Join page only: required fields get a red asterisk after the label instead of the kit's "(required)".
 * The asterisk is hidden from screen readers; the controls carry `required`, which they announce.
 * Not the kit's way (Field's `required` shows "(required)"): check with the design-system owner before
 * reusing it elsewhere.
 */
const Asterisk = styled.span`
  margin-left: var(--space-1);
  color: var(--color-danger);
`;

function RequiredLabel({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <Asterisk aria-hidden="true">*</Asterisk>
    </>
  );
}

/* First and last name side by side; stacked on phones. */
const NameRow = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-4);

  @media (max-width: 479px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

/* After cancelling on PayPal: says nothing was charged, and that their details are still here. */
const Notice = styled.p`
  display: flex;
  gap: var(--space-2);
  align-items: flex-start;
  margin: 0;
  /* --space-3 on the left too: the icon starts on the same line as the text inside the fields below. */
  padding: var(--space-3);
  border-radius: var(--radius-md);
  background: var(--color-secondary);
  font-size: var(--text-sm);
  line-height: var(--leading-ui);
  color: var(--color-text);

  & > svg {
    flex: none;
    margin-top: 2px;
    color: var(--color-text-muted);
  }
`;

const Pay = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding-top: var(--space-2);
`;

/* "Support gifted memberships": the checkbox, then what it costs right under it. */
const Gift = styled.div`
  display: flex;
  flex-direction: column;
`;

/* Lined up with the label text: past the 20px box and the kit's --space-2 gap after it. */
const GiftHint = styled.p`
  margin: 0;
  padding-left: calc(var(--space-5) + var(--space-1));
  font-size: var(--text-sm);
  line-height: var(--leading-ui);
  color: var(--color-text-muted);
`;

/** What one year costs: the tier, doubled when they support gifted memberships. */
const yearly = (plan: JoinTier, gift: boolean) => (gift ? plan.price * 2 : plan.price);

/* PayPal's own mark (paypalobjects.com, unchanged), at icon size. Decorative: the label says PayPal. */
const PayPalMark = styled(Image)`
  flex: none;
`;

const tierOptions = (tiers: JoinTier[]) => tiers.map((p) => ({ value: p.id, label: `${p.name}: ${dollars(p.price)} a year` }));

type Errors = Partial<Record<keyof JoinDetails, string>>;

function check(d: JoinDetails): Errors {
  const e: Errors = {};
  if (!d.firstName.trim()) e.firstName = "Enter your first name.";
  if (!d.lastName.trim()) e.lastName = "Enter your last name.";
  if (!d.email.trim()) e.email = "Enter your email address.";
  else if (!usableEmail(d.email)) e.email = "Enter an email address like name@example.com.";
  if (!d.planId) e.planId = "Choose a membership tier.";
  return e;
}

/* ---------- Why join: split screen ---------- */

/* The photo panel (PhotoPanel.tsx) with the headline on the left, the benefits and the button on the right. */

const VisualTitle = styled.h1`
  margin: 0;
  max-width: 16ch;
  font-size: var(--text-xl);
  font-weight: var(--weight-medium);
  line-height: var(--leading-heading);
  color: var(--taupe-50);

  &:focus {
    outline: none;
  }
`;

const VisualLede = styled.p`
  margin: 0;
  max-width: 44ch;
  font-size: var(--text-md);
  line-height: var(--leading-body);
  color: var(--taupe-100);

  & strong {
    font-weight: var(--weight-medium);
    color: var(--taupe-50);
  }
`;

/* position: relative holds the clouds, which sit across its top behind the benefits. */
const Side = styled.div`
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--space-8) var(--space-6);

  @media (max-width: 599px) {
    padding: var(--space-6) var(--space-4) var(--space-7);
  }
`;

/*
 * The line drawing of Waterloo Region's skyline from the referral page, along the bottom of the screen.
 * The PNG is a mask, so the lines take a token colour: quiet grey in light mode, white in dark mode.
 */
const SkylineLines = styled.div`
  width: calc(100% - 2 * var(--space-4));
  max-width: 1200px;
  margin: 0 auto;
  aspect-ratio: 1600 / 182;
  background-color: var(--color-border-strong);
  mask-position: center bottom;
  mask-size: contain;
  mask-repeat: no-repeat;
  pointer-events: none;

  @media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) & {
      background-color: var(--taupe-50);
    }
  }
  :root[data-theme="dark"] & {
    background-color: var(--taupe-50);
  }

  /* On the welcome screen: pinned to the bottom of the right side, behind the content. */
  &[data-pinned] {
    position: absolute;
    left: var(--space-4);
    right: var(--space-4);
    bottom: 0;
    width: auto;
  }

  /*
   * On the form: fixed to the bottom of the window, so the gift line growing the right column never moves
   * it or makes the page scroll (PM, 28 Nov). Phones keep it at the end of the page, under the form.
   */
  @media (min-width: 800px) {
    &[data-floor] {
      position: fixed;
      left: 50%;
      bottom: 0;
      transform: translateX(-50%);
    }
  }
`;

function Skyline({ pinned = false, floor = false }: { pinned?: boolean; floor?: boolean }) {
  return (
    <SkylineLines
      aria-hidden="true"
      data-pinned={pinned ? "" : undefined}
      data-floor={floor ? "" : undefined}
      style={{ maskImage: `url(${skyline.src})`, WebkitMaskImage: `url(${skyline.src})` }}
    />
  );
}

/* The form screen: the form and benefits, then the skyline along the bottom of the window. */
const Screen = styled.main`
  position: relative;
  display: flex;
  flex-direction: column;
  min-height: 100vh;
`;

const SideInner = styled.div`
  position: relative;
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
  width: 100%;
  max-width: 440px;
`;

const Benefits = styled.ul`
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: var(--space-2) var(--space-5);
  list-style: none;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);

  & > li + li {
    border-top: 1px solid var(--color-border);
  }
`;

const Benefit = styled.li`
  display: flex;
  gap: var(--space-3);
  align-items: flex-start;
  padding: var(--space-4) 0;
  font-size: var(--text-sm);
  line-height: var(--leading-ui);
  color: var(--color-text-muted);

  /* Centred on the title's first line, by construction: the 20px icon (withIcons' size) in one line box. */
  & > svg {
    flex: none;
    margin-top: calc((1lh - 20px) / 2);
    color: var(--color-primary);
  }
  & strong {
    display: block;
    margin-bottom: var(--space-1);
    font-weight: var(--weight-medium);
    color: var(--color-text);
  }
`;

/* Beside the form: the heading inside the box, above the list. */
const BenefitsBox = styled.section`
  padding: var(--space-5) var(--space-5) var(--space-2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);

  & > h2 {
    margin: 0;
    font-size: var(--text-md);
    font-weight: var(--weight-medium);
    line-height: var(--leading-heading);
    color: var(--color-text);
  }
`;

const BoxedList = styled(Benefits)`
  padding: 0;
  border: 0;
  border-radius: 0;
  background: none;
`;

/*
 * What they're about to pay, at the top of the right column, the way checkout pages show it (Squarespace,
 * Flodesk, Etsy on Mobbin): the item with its price on the right, a line, then the total, larger.
 */
const SummaryBox = styled.section`
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: var(--space-5);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
`;

const SummaryLine = styled.div`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-4);
  font-size: var(--text-sm);
  line-height: var(--leading-ui);
  color: var(--color-text);
  font-variant-numeric: tabular-nums;

  & strong {
    display: block;
    font-weight: var(--weight-medium);
  }
  & small {
    display: block;
    font-size: var(--text-sm);
    color: var(--color-text-muted);
  }

  /* The total: under a line, larger. */
  &[data-total] {
    padding-top: var(--space-4);
    border-top: 1px solid var(--color-border);
    font-size: var(--text-md);
    font-weight: var(--weight-medium);
  }
  &[data-total] > :last-child {
    font-size: var(--text-lg);
  }
`;

/* The currency before a total, quieter than the number. */
const Currency = styled.span`
  margin-right: var(--space-1);
  font-size: var(--text-xs);
  font-weight: var(--weight-regular);
  color: var(--color-text-muted);
`;

/**
 * The chosen tier and what it costs, plus the gift line when they support gifted memberships. Shown once a
 * tier is chosen; updates as they change it, announced once through this one live region.
 */
function OrderSummary({ plan, gift }: { plan: JoinTier; gift: boolean }) {
  return (
    <SummaryBox role="status" aria-label="Total" aria-live="polite">
      <SummaryLine>
        <span>
          <strong>{plan.name} membership</strong>
          {/* The PayPal subscription renews every year (PM, 1 Dec). */}
          <small>1 year · Auto-renews</small>
        </span>
        <span>{dollars(plan.price)}</span>
      </SummaryLine>
      {gift && (
        <SummaryLine>
          <span>
            <strong>Gifted memberships</strong>
            <small>1 year</small>
          </span>
          <span>{dollars(plan.price)}</span>
        </SummaryLine>
      )}
      <SummaryLine data-total="">
        <span>Total</span>
        <span>
          <Currency>CAD</Currency>
          {dollars(yearly(plan, gift))}
        </span>
      </SummaryLine>
    </SummaryBox>
  );
}

/* The total above the benefits in the right column. */
const AsideStack = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
`;

/**
 * The benefits (3 to 5) in one card, "Membership benefits" inside it: on the welcome screen and beside the
 * form. They're the join page's content, edited on Signup links › Join page.
 */
function MembershipBenefits({ benefits }: { benefits: ShownItem[] }) {
  return (
    <BenefitsBox aria-labelledby="membership-benefits">
      <h2 id="membership-benefits">Membership benefits</h2>
      <BoxedList>
        {benefits.map((b) => (
          <Benefit key={b.id}>
            {b.icon}
            <span>
              <strong>{b.name}</strong>
              {b.description}
            </span>
          </Benefit>
        ))}
      </BoxedList>
    </BenefitsBox>
  );
}

export interface JoinPageProps {
  /**
   * The join page's content (today's copy until something is published), icons already drawn on the server.
   * The heading and subheading are the website's welcome; referral, event and social links keep their own
   * greeting, and social uses the subheading.
   */
  content: { heading: string; subheading: string; benefits: ShownItem[] };
  /** The published tiers, in order; the placeholder plans when there are none. */
  tiers: JoinTier[];
  channel: Channel;
  /** The referral code from the link, carried through PayPal so the referrer is credited. */
  referralCode?: string;
  /** Back from PayPal without paying: open on the form, details kept, with a note. */
  cancelled?: boolean;
  /**
   * Shows "Support gifted memberships". Off by default: turn it on for a real join page only once every
   * offered tier has a PayPal gift plan at exactly double its price, and startJoin refuses a gift it has no
   * plan for (docs/launch/backend-needed.md, section 17, "Gifted memberships"). Otherwise the page would show double while
   * PayPal charges single.
   */
  giftEnabled?: boolean;
  /** The first name of the member whose referral link this is. The design's stand-in name without it. */
  referrer?: string;
  /** The real Pay: starts the PayPal subscription and answers with PayPal's page. The design's stand-in without it. */
  start?: (details: JoinDetails) => Promise<{ url: string } | { error: string }>;
}

export function JoinPage({
  content,
  tiers: published,
  channel,
  referralCode,
  cancelled = false,
  giftEnabled = false,
  referrer,
  start: startJoin,
}: JoinPageProps) {
  const tiers = offeredTiers(published);
  const prices = tiers.map((t) => t.price);
  const welcome = welcomeFor(channel, content, referrer);
  const saved = useSavedDetails();
  const params = useSearchParams();
  const screen = screenFrom(params.get("step"), cancelled);
  const [details, setDetails] = React.useState<JoinDetails | null>(null);
  const [errors, setErrors] = React.useState<Errors>({});
  const [leaving, setLeaving] = React.useState(false);
  const [failed, setFailed] = React.useState<string>();
  // What's typed, or (before anything is typed) what was saved before going to PayPal. Otherwise the
  // form starts empty, even from a referral link: they type their own details.
  // The gift always starts unticked; back from PayPal it keeps their own choice, like their details.
  const start: JoinDetails = { firstName: "", lastName: "", email: "", planId: "", gift: false };
  const values = details ?? (cancelled ? saved : start);
  const plan = tiers.find((p) => p.id === values.planId);
  const gift = giftEnabled && values.gift;
  const via = channel === "website" ? undefined : channel;

  const headingRef = React.useRef<HTMLHeadingElement>(null);
  const firstRender = React.useRef(true);
  // After the first screen, each screen change moves focus to the new heading.
  React.useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [screen]);

  // The browser's own history, not router.push: a new server render of /join would count the signup link's click again.
  function show(next: Screen) {
    const query = new URLSearchParams(params);
    if (next === "why" && !cancelled) query.delete("step");
    else query.set("step", next);
    window.history.pushState(next === "details" ? { joinFromWhy: true } : null, "", `?${query}`);
  }

  // Back to the welcome they came from, or to a new one when the page opened on the form.
  function back() {
    if (window.history.state?.joinFromWhy) window.history.back();
    else show("why");
  }

  function set<K extends keyof JoinDetails>(key: K, value: JoinDetails[K]) {
    setDetails({ ...values, [key]: value });
    if (errors[key]) setErrors({ ...errors, [key]: undefined });
  }

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const found = check(values);
    setErrors(found);
    const first = (Object.keys(found) as (keyof JoinDetails)[])[0];
    if (first) {
      document.getElementById(`join-${first}`)?.focus();
      return;
    }
    saveDetails({ ...values, gift });
    setLeaving(true);
    if (!startJoin) {
      window.location.assign(
        withChannel("/design/membership/paypal", { plan: values.planId, gift: gift ? "1" : undefined, via, ref: referralCode }),
      );
      return;
    }
    setFailed(undefined);
    startJoin(values)
      .catch(() => ({ error: memberCopy.errors.generic }))
      .then((result) => {
        if ("url" in result) return window.location.assign(result.url);
        setFailed(result.error);
        setLeaving(false);
      });
  }

  if (screen === "why") {
    return (
      <Split data-design-public="">
        <PhotoPanel>
          {/* An invitation: the envelope sits above the heading, white like the text on the photo. */}
          <Icon icon={Mail} size={32} />
          <VisualTitle ref={headingRef} tabIndex={-1}>
            {welcome.title}
          </VisualTitle>
          <VisualLede>
            {/* Referral and event greetings carry {range}, the tiers' price range in bold; the admin's subheading is plain text. */}
            {welcome.lede.includes("{range}") ? (
              <>
                {welcome.lede.split("{range}")[0]}
                <strong>
                  {Math.min(...prices) === Math.max(...prices)
                    ? `${dollars(Math.min(...prices))} a year`
                    : `${dollars(Math.min(...prices))} to ${dollars(Math.max(...prices))} a year`}
                </strong>
                {welcome.lede.split("{range}")[1]}
              </>
            ) : (
              welcome.lede
            )}
          </VisualLede>
        </PhotoPanel>
        <Side>
          <Clouds />
          <Skyline pinned />
          <SideInner>
            <MembershipBenefits benefits={content.benefits} />
            <Button type="button" $size="lg" onClick={() => show("details")}>
              Become a member
              <Icon icon={ArrowRight} />
            </Button>
          </SideInner>
        </Side>
      </Split>
    );
  }

  return (
    <Screen data-design-public="">
      <Clouds margins />
      <Page>
        <BackRow>
          <BackButton type="button" $variant="ghost" $size="sm" onClick={back}>
            <Icon icon={ArrowLeft} />
            Back
          </BackButton>
        </BackRow>
        <DetailsForm noValidate onSubmit={submit}>
          <StepHead>
            <Title ref={headingRef} tabIndex={-1}>
              Become an SDC member
            </Title>
          </StepHead>

          {cancelled && (
            <Notice role="status">
              <Icon icon={Info} />
              <span>Payment cancelled, so you haven&rsquo;t been charged. Your details are still here.</span>
            </Notice>
          )}
          {failed && (
            <Notice role="alert">
              <Icon icon={Info} />
              <span>{failed}</span>
            </Notice>
          )}

          <NameRow>
            <Field id="join-firstName" label={<RequiredLabel>First name</RequiredLabel>} error={errors.firstName}>
              {(p) => (
                <Input
                  {...p}
                  required
                  name="firstName"
                  maxLength={100}
                  placeholder="e.g. Alex"
                  autoComplete="given-name"
                  value={values.firstName}
                  onChange={(e) => set("firstName", capitalizeField(e.target))}
                />
              )}
            </Field>
            <Field id="join-lastName" label={<RequiredLabel>Last name</RequiredLabel>} error={errors.lastName}>
              {(p) => (
                <Input
                  {...p}
                  required
                  name="lastName"
                  maxLength={100}
                  placeholder="e.g. Morgan"
                  autoComplete="family-name"
                  value={values.lastName}
                  onChange={(e) => set("lastName", capitalizeField(e.target))}
                />
              )}
            </Field>
          </NameRow>
          <Field id="join-email" label={<RequiredLabel>Email address</RequiredLabel>} error={errors.email}>
            {/* Finishes common domains as they type ("alex@g" offers gmail.com; Tab, → or tapping the key
                accepts it), the same field as the referral page's. */}
            {(p) => (
              <EmailInput
                {...p}
                required
                name="email"
                maxLength={254}
                placeholder="e.g. alex@example.com"
                autoComplete="email"
                value={values.email}
                onValue={(email) => set("email", email)}
              />
            )}
          </Field>
          <Field id="join-planId" label={<RequiredLabel>Membership tier</RequiredLabel>} error={errors.planId}>
            {(p) => (
              <Select
                {...p}
                required
                name="planId"
                options={tierOptions(tiers)}
                placeholder="Choose a tier"
                value={values.planId}
                onValueChange={(v) => {
                  // Radix reports "" when the value arrives after hydration; that isn't a choice.
                  if (v) set("planId", v);
                }}
              />
            )}
          </Field>

          {/* Only once a tier is chosen: before that there's no amount to add. */}
          {giftEnabled && plan && (
            <Gift>
              <Checkbox
                id="join-gift"
                name="gift"
                label="Support gifted memberships"
                aria-describedby="join-gift-hint"
                checked={values.gift}
                onCheckedChange={(v) => set("gift", v === true)}
              />
              <GiftHint id="join-gift-hint">
                Adds {dollars(plan.price)} a year, so you pay {dollars(plan.price * 2)} a year.
              </GiftHint>
            </Gift>
          )}

          <Pay>
            <Button type="submit" $size="lg" disabled={leaving}>
              <PayPalMark src={paypalMark} alt="" width={20} height={20} />
              {plan ? `Pay ${dollars(yearly(plan, gift))} with PayPal` : "Pay with PayPal"}
            </Button>
          </Pay>
        </DetailsForm>
        <Aside>
          <AsideStack>
            {/* Only once a tier is chosen: before that it would be all dashes. */}
            {plan && <OrderSummary plan={plan} gift={gift} />}
            <MembershipBenefits benefits={content.benefits} />
          </AsideStack>
        </Aside>
      </Page>
      <Skyline floor />
    </Screen>
  );
}
