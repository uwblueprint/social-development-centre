"use client";

import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { css, styled } from "next-yak";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Select } from "@/components/ui/Select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/ToggleGroup";
import {
  EMAILS,
  STATUS_LABEL,
  STATUS_VARIANT,
  type Audience,
  type Digest,
  type Email,
} from "./data";

/*
 * The digest answers one question first: do I have to do anything? Two lists of rows on one grid: text on
 * the left inset, a to-do's button ending on the right inset, centred on the row. Rows are separated by 1px
 * lines. Three type styles: the title, a to-do's first line, body; small muted labels for the date and the
 * two list names.
 */
const DigestWrap = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-6);
  align-self: stretch;

  p,
  h3,
  ul {
    margin: 0;
  }
`;

/** Each section's heading carries its date: what's to do as of today, and what's new since the last digest. */
const SectionHeading = styled.h3`
  padding-bottom: var(--space-2);
  border-bottom: 1px solid var(--color-border);
  font-size: var(--text-lg);
  font-weight: var(--weight-medium);
  line-height: var(--leading-body);
  color: var(--color-brand-heading);
`;

const Bullets = styled.ul`
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-3) 0 0 var(--space-5);
  list-style: disc;
`;

const Rows = styled.ul`
  padding: 0;
  list-style: none;

  > li {
    display: flex;
    align-items: center;
    gap: var(--space-4);
    padding: var(--space-3) 0;
    border-bottom: 1px solid var(--color-border);
  }
  > li:last-child {
    border-bottom: 0;
  }
`;

const RowText = styled.div`
  flex: 1;
  min-width: 0;
`;

const RowAction = styled(Button)`
  flex: none;
  white-space: nowrap;
`;

function DigestBody({ digest }: { digest: Digest }) {
  return (
    <DigestWrap>
      {digest.todo.length > 0 && (
        <section>
          <SectionHeading>To do for {digest.date}</SectionHeading>
          <Rows>
            {digest.todo.map((item) => (
              <li key={item.title}>
                <RowText>
                  <p>{item.title}</p>
                  <p>{item.detail}</p>
                </RowText>
                <RowAction type="button" $variant="secondary">
                  {item.action}
                </RowAction>
              </li>
            ))}
          </Rows>
        </section>
      )}

      {digest.fyi.length > 0 && (
        <section>
          <SectionHeading>
            New notifications since {digest.since}
          </SectionHeading>
          <Bullets>
            {digest.fyi.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </Bullets>
        </section>
      )}
    </DigestWrap>
  );
}

export type Show = "all" | Audience;

const Page = styled.main`
  min-height: 100dvh;
  background: var(--color-surface);
  padding: var(--space-6) var(--space-4) var(--space-8);
`;

const Column = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
  width: 100%;
  max-width: 640px;
  margin: 0 auto;
`;

const Heading = styled.h1`
  margin: 0;
  font-size: var(--text-xl);
  font-weight: var(--weight-medium);
  line-height: var(--leading-heading);
  color: var(--color-text);
`;

const Controls = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: var(--space-3);
`;

const Jump = styled.div`
  flex: 1 1 240px;
  min-width: 0;
`;

const Stepper = styled.div`
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin-left: auto;
`;

const Count = styled.span`
  min-width: 5ch;
  text-align: center;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
  font-variant-numeric: tabular-nums;
`;

const About = styled.section`
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
`;

const AboutTop = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
`;

const Name = styled.h2`
  margin: 0;
  font-size: var(--text-lg);
  font-weight: var(--weight-medium);
  line-height: var(--leading-heading);
  color: var(--color-text);
`;

const Line = styled.p`
  margin: 0;
  line-height: var(--leading-body);
  color: var(--color-text-muted);

  strong {
    font-weight: var(--weight-medium);
    color: var(--color-text);
  }
`;

/** Matches supabase/templates/sign-in.html: one white card with the logo, a heading, text and one button. */
const Sheet = styled.article`
  background: var(--color-bg);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
`;

const Envelope = styled.dl`
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: var(--space-1) var(--space-3);
  margin: 0;
  padding: var(--space-3) var(--space-5);
  border-bottom: 1px solid var(--color-border);
  font-size: var(--text-sm);
  line-height: var(--leading-ui);

  dt {
    color: var(--color-text-subtle);
  }
  dd {
    margin: 0;
    color: var(--color-text);
    overflow-wrap: anywhere;
  }
`;

const Body = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-4);
  padding: var(--space-7) var(--space-6);
  font-size: var(--text-md);
  line-height: var(--leading-body);
  color: var(--color-text);

  @media (max-width: 480px) {
    padding: var(--space-6) var(--space-4);
  }
`;

const Title = styled.h3`
  margin: 0;
  font-size: var(--text-lg);
  font-weight: var(--weight-medium);
  line-height: var(--leading-body);
  color: var(--color-brand-heading);
`;

const Paragraph = styled.p`
  margin: 0;
`;

const CopyLink = styled.p`
  margin: 0;

  span {
    display: block;
    overflow-wrap: anywhere;
    text-decoration: underline;
  }
`;

const Facts = styled.dl`
  display: grid;
  grid-template-columns: max-content 1fr;
  align-self: stretch;
  margin: 0;
  border-top: 1px solid var(--color-border);

  dt,
  dd {
    margin: 0;
    padding: var(--space-2) 0;
    border-bottom: 1px solid var(--color-border);
  }
  dt {
    padding-right: var(--space-5);
  }
`;

/** `$plain`: no divider above, for the short sign-in footer. */
const Small = styled.div<{ $plain?: boolean }>`
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  align-self: stretch;
  padding-top: var(--space-4);
  border-top: 1px solid var(--color-border);

  ${({ $plain }) =>
    $plain &&
    css`
      padding-top: 0;
      border-top: 0;
    `}

  p {
    margin: 0;
  }
`;

/** Small grey text for the digest's settings link, so it reads as fine print, not content. */
const FinePrint = styled.p`
  margin: 0;
  font-size: var(--text-sm);
  color: var(--color-text-muted);

  span {
    text-decoration: underline;
  }
`;

const FooterLinks = styled.p`
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1) var(--space-3);
  margin: 0;

  span {
    text-decoration: underline;
  }
`;

function EmailFooter({ email }: { email: Email }) {
  if (email.footer === "sign-in") return null;
  if (email.footer === "digest") {
    return (
      <Small>
        <FinePrint>
          <span>Change which notifications you get</span>
        </FinePrint>
      </Small>
    );
  }
  if (email.footer === "admin") {
    return (
      <Small>
        <p>You’re getting this because you turned on this alert in Settings.</p>
        <FooterLinks>
          <span>Change email alerts</span>
        </FooterLinks>
      </Small>
    );
  }
  return (
    <Small>
      <p>Suhanya Ketheeswaran, Social Development Centre Waterloo Region</p>
      <p>You’re getting this because you’re an SDC member.</p>
      <FooterLinks>
        <span>Unsubscribe</span>
        <span>Change or cancel membership</span>
        <span>Refer a friend</span>
      </FooterLinks>
    </Small>
  );
}

function EmailSheet({ email }: { email: Email }) {
  return (
    <Sheet aria-label={`Email: ${email.subject}`}>
      <Envelope>
        <dt>From</dt>
        <dd>
          {email.audience === "admins"
            ? "Potluck"
            : "Social Development Centre"}
        </dd>
        <dt>To</dt>
        <dd>{email.to}</dd>
        <dt>Subject</dt>
        <dd>{email.subject}</dd>
      </Envelope>
      {email.digest ? (
        <Body>
          <DigestBody digest={email.digest} />
          <EmailFooter email={email} />
        </Body>
      ) : (
        <Body>
          {/* Admin emails come from Potluck, the product, so they carry no SDC logo. */}
          {email.audience === "members" && (
            <Image
              src="/brand/sdc-logo.png"
              alt="Social Development Centre Waterloo Region"
              width={92}
              height={72}
            />
          )}
          <Title>{email.title}</Title>
          {email.body.map((paragraph) => (
            <Paragraph key={paragraph}>{paragraph}</Paragraph>
          ))}
          {email.facts && (
            <Facts>
              {email.facts.map(([term, value]) => (
                <Fragment key={term}>
                  <dt>{term}</dt>
                  <dd>{value}</dd>
                </Fragment>
              ))}
            </Facts>
          )}
          {email.action && (
            <Button type="button" $size="lg">
              {email.action}
            </Button>
          )}
          {email.copyLink && (
            <CopyLink>
              Or copy this link into your browser:
              <span>{email.copyLink}</span>
            </CopyLink>
          )}
          <EmailFooter email={email} />
        </Body>
      )}
    </Sheet>
  );
}

const AUDIENCE_LABEL: Record<Audience, string> = {
  members: "To members",
  admins: "To admins",
};

export function EmailCarousel({
  initialId,
  initialShow,
}: {
  initialId?: string;
  initialShow: Show;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [show, setShow] = useState<Show>(initialShow);
  const list = useMemo(
    () => (show === "all" ? EMAILS : EMAILS.filter((e) => e.audience === show)),
    [show],
  );
  const [id, setId] = useState(() =>
    list.some((e) => e.id === initialId) ? initialId! : list[0].id,
  );

  const index = Math.max(
    0,
    list.findIndex((e) => e.id === id),
  );
  const email = list[index];

  // View state lives in the URL; defaults (first email, everyone) stay out.
  useEffect(() => {
    const params = new URLSearchParams();
    if (show !== "all") params.set("show", show);
    if (email.id !== list[0].id) params.set("email", email.id);
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, {
      scroll: false,
    });
  }, [show, email.id, list, pathname, router]);

  const step = useCallback(
    (by: number) => setId(list[(index + by + list.length) % list.length].id),
    [index, list],
  );

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
        return;
      const target = event.target as HTMLElement | null;
      if (
        target?.closest(
          "input, textarea, [role=combobox], [role=listbox], [role=radiogroup], [role=group]",
        )
      )
        return;
      if (event.key === "ArrowRight") step(1);
      else if (event.key === "ArrowLeft") step(-1);
      else return;
      event.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step]);

  function changeShow(next: string) {
    if (next !== "all" && next !== "members" && next !== "admins") return;
    const nextList =
      next === "all" ? EMAILS : EMAILS.filter((e) => e.audience === next);
    setShow(next);
    if (!nextList.some((e) => e.id === id)) setId(nextList[0].id);
  }

  return (
    <Page>
      <Column>
        <Heading>Every email the platform sends</Heading>

        <Controls>
          <ToggleGroup
            type="single"
            value={show}
            onValueChange={changeShow}
            aria-label="Who gets the email"
          >
            <ToggleGroupItem value="all">All</ToggleGroupItem>
            <ToggleGroupItem value="members">Members</ToggleGroupItem>
            <ToggleGroupItem value="admins">Admins</ToggleGroupItem>
          </ToggleGroup>
          <Jump>
            <Field label="Email">
              {(props) => (
                <Select
                  {...props}
                  value={email.id}
                  onValueChange={setId}
                  options={list.map((e) => ({
                    value: e.id,
                    label: `${e.name} · ${STATUS_LABEL[e.status]}`,
                  }))}
                />
              )}
            </Field>
          </Jump>
          <Stepper>
            <Button
              type="button"
              $variant="outline"
              aria-label="Previous email"
              onClick={() => step(-1)}
            >
              <Icon icon={ChevronLeft} />
            </Button>
            <Count aria-live="polite">
              {index + 1} of {list.length}
            </Count>
            <Button
              type="button"
              $variant="outline"
              aria-label="Next email"
              onClick={() => step(1)}
            >
              <Icon icon={ChevronRight} />
            </Button>
          </Stepper>
        </Controls>

        <About aria-label="About this email">
          <AboutTop>
            <Badge $variant={STATUS_VARIANT[email.status]}>
              {STATUS_LABEL[email.status]}
            </Badge>
            <Badge $variant="outline">{AUDIENCE_LABEL[email.audience]}</Badge>
          </AboutTop>
          <Name>{email.name}</Name>
          <Line>
            <strong>Sends when</strong> {email.when}
          </Line>
          <Line>{email.note}</Line>
        </About>

        <EmailSheet email={email} />
      </Column>
    </Page>
  );
}
