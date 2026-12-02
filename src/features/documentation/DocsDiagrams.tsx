"use client";

import * as React from "react";
import { ArrowDown } from "lucide-react";
import { styled } from "next-yak";
import { Badge } from "@/components/ui/Badge";
import { Icon } from "@/components/ui/Icon";

/*
 * Diagrams for the Documentation page, drawn with the kit so they match the product: the same status words and
 * badges staff see on screen, in both themes, as real text (so they're searchable, zoomable and read aloud).
 * A guide places one with `:::diagram <name>` and a caption (load.ts).
 *
 * Every diagram is one vertical timeline that fits the text column: numbered steps on a single line, one short
 * sentence each, side cases as a small indented list under the step they belong to, and at most one tinted note for
 * when things stop. No grid of boxes.
 */

const Timeline = styled.ol`
  /* Doubled so the guide's own list spacing (Prose ol, li + li) doesn't indent or space the timeline. */
  && {
    margin: 0;
    padding: 0;
  }
  && > li {
    margin: 0;
  }
  list-style: none;
  font-size: var(--text-sm);
  line-height: var(--leading-body);
  color: var(--color-text-muted);
`;

const Marker = styled.span`
  position: relative;
  z-index: 1;
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border: 1px solid var(--color-border-strong);
  border-radius: 50%;
  background: var(--color-bg);
  font-size: var(--text-xs);
  font-weight: var(--weight-medium);
  color: var(--color-text);
`;

const Item = styled.li<{ $focus?: boolean }>`
  position: relative;
  display: grid;
  grid-template-columns: 28px minmax(0, 1fr);
  gap: var(--space-3);
  padding-bottom: var(--space-5);

  /* The line joining this step to the next. */
  &:not(:last-child)::before {
    content: "";
    position: absolute;
    top: 28px;
    bottom: 0;
    left: 13.5px;
    width: 1px;
    background: var(--color-border-strong);
  }
  &:last-child {
    padding-bottom: 0;
  }

  ${({ $focus }) =>
    $focus &&
    `
    & > span:first-child {
      border-color: var(--color-primary);
      background: var(--color-primary);
      color: var(--color-on-primary);
    }
  `}
`;

const Body = styled.div`
  display: grid;
  gap: var(--space-1);
  padding-top: 3px;
`;

const Title = styled.span`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  font-weight: var(--weight-medium);
  color: var(--color-text);
`;

/** What moves someone to this step ("Unsubscribe", "Cancel membership"), above its title. */
const Via = styled.span`
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  font-size: var(--text-xs);
  color: var(--color-text-muted);
`;

const Aside = styled.ul`
  display: grid;
  gap: var(--space-1);
  && {
    margin: var(--space-2) 0 0;
    padding: 0 0 0 var(--space-3);
  }
  && > li {
    margin: 0;
  }
  border-left: 2px solid var(--color-border);
  list-style: none;

  strong {
    font-weight: var(--weight-medium);
    color: var(--color-text);
  }
`;

const Note = styled.div`
  display: grid;
  gap: var(--space-2);
  margin-top: var(--space-5);
  padding: var(--space-3) var(--space-4);
  border: 1px solid var(--color-danger-border);
  border-radius: var(--radius-md);
  background: var(--color-danger-subtle);
  font-size: var(--text-sm);
  line-height: var(--leading-body);
  color: var(--color-text);

  ul {
    display: grid;
    gap: var(--space-1);
    margin: 0;
    padding-left: var(--space-4);
  }
`;

function Step({
  n,
  title,
  via,
  focus,
  children,
}: {
  n: React.ReactNode;
  title: React.ReactNode;
  via?: string;
  focus?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <Item $focus={focus}>
      <Marker>{n}</Marker>
      <Body>
        {via && (
          <Via>
            <Icon icon={ArrowDown} size={12} />
            {via}
          </Via>
        )}
        <Title>{title}</Title>
        {children}
      </Body>
    </Item>
  );
}

/** How one person's automatic email gets to them, with the statuses the Outbox shows on the way. */
function EmailJourney() {
  return (
    <div role="group" aria-label="How an automatic email reaches one person">
      <Timeline>
        <Step n={1} title="Something happens">
          They join, refer a friend, get a tag or cancel, or a set date arrives.
        </Step>
        <Step n={2} title="Potluck waits">
          It waits up to 24 hours, or for the delay you chose.
        </Step>
        <Step n={3} focus title="It waits in the Outbox">
          <span>
            It shows as <Badge>Scheduled</Badge> if it sends on its own, or <Badge $variant="warning">Waiting for review</Badge> if it waits
            for you.
          </span>
          <Aside>
            <li>
              <strong>If you approve it,</strong> it becomes Scheduled.
            </li>
            <li>
              <strong>If you edit it,</strong> it&apos;s marked <Badge>Edited</Badge> and keeps your words.
            </li>
            <li>
              <strong>If its day passes,</strong> it shows <Badge $variant="warning">2 days late</Badge> and still waits for you.
            </li>
          </Aside>
        </Step>
        <Step n={4} title="It's sent">
          It goes out in the next daily send, at about 10:30 am.
        </Step>
      </Timeline>
      <Note>
        <span>
          <Badge $variant="danger">Not sent</Badge> It stops when:
        </span>
        <ul>
          <li>you select Delete email</li>
          <li>they unsubscribe (unless it&apos;s a required notice)</li>
          <li>they no longer match Who gets it</li>
          <li>the automatic email is unpublished or moved to trash</li>
        </ul>
        <span>
          <Badge $variant="danger">Couldn&apos;t send</Badge> Potluck tried 3 times and stopped. It shows in the Couldn&apos;t send tab and
          the bell.
        </span>
      </Note>
    </div>
  );
}

/** What happens at the daily send, and what "approve before 10:30" means. */
function DailySend() {
  return (
    <div role="group" aria-label="What happens each day at about 10:30 am">
      <Timeline>
        <Step n={1} title="Before 10:30 am">
          Anything you approve now goes out today.
        </Step>
        <Step n={2} focus title="At about 10:30 am, the daily send runs">
          It sends every Scheduled email that&apos;s due, tries failed emails again (3 tries in all) and sends each admin their email
          alerts.
        </Step>
        <Step n={3} title="After 10:30 am">
          Anything you approve now goes out tomorrow.
        </Step>
      </Timeline>
    </div>
  );
}

/** The four states a person can be in, and what moves them between them. */
function PersonStates() {
  return (
    <div role="group" aria-label="What unsubscribe, cancel and delete each do to a person">
      <Timeline>
        <Step n={1} focus title="Member">
          They get SDC&apos;s emails, can vote and show in People.
        </Step>
        <Step
          n={2}
          via="Unsubscribe"
          title={
            <>
              Member, <Badge>Unsubscribed</Badge>
            </>
          }
        >
          They are still a member and can vote, but they get only required notices, like the AGM notice. Resubscribe undoes it.
        </Step>
        <Step n={3} via="Cancel membership" title={<Badge $variant="warning">Cancelled</Badge>}>
          Their membership and vote end right away, and PayPal stops. They stay in People with their history.
        </Step>
        <Step n={4} via="Delete person" title="Deleted">
          They leave People with their tags and notes, and this can&apos;t be undone. Their payments stay in Payments.
        </Step>
      </Timeline>
    </div>
  );
}

/** How someone joins online, and the detours that bring people to this guide. */
function JoinFlow() {
  return (
    <div role="group" aria-label="How someone joins online">
      <Timeline>
        <Step n={1} title="They open the join page">
          They arrive from the website, a signup link or a QR code, enter their details and pick a tier.
        </Step>
        <Step n={2} title="They pay with PayPal">
          <span>They pay on SDC&apos;s PayPal page, and it renews every year.</span>
          <Aside>
            <li>
              <strong>If they cancel on PayPal,</strong> they return to the join page with their details kept.
            </li>
            <li>
              <strong>If PayPal is slow,</strong> they can take a few minutes to show up in People.
            </li>
          </Aside>
        </Step>
        <Step n={3} focus title="They're in">
          <span>They show in People and Payments, and the welcome emails start.</span>
          <Aside>
            <li>
              <strong>If their email is already in Potluck,</strong> Potluck updates the same person, so there&apos;s no duplicate.
            </li>
          </Aside>
        </Step>
      </Timeline>
    </div>
  );
}

export const DIAGRAMS: Record<string, React.ComponentType> = {
  "email-journey": EmailJourney,
  "daily-send": DailySend,
  "person-states": PersonStates,
  "join-flow": JoinFlow,
};
