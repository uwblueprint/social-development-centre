"use client";

import * as React from "react";
import { ArrowDown, ArrowRight, Clock, CornerDownRight } from "lucide-react";
import { styled } from "next-yak";
import { Badge } from "@/components/ui/Badge";
import { Icon } from "@/components/ui/Icon";

/*
 * Diagrams for the Documentation page, drawn with the kit so they match the product: the same status words and
 * badges staff see on screen, in both themes, as real text (so they're searchable, zoomable and read aloud).
 * A guide places one with `:::diagram <name>` and a caption (load.ts). Each answers a question staff actually ask:
 * "when will it send?", "why didn't they get it?", "what's the difference between cancel and delete?".
 */

const Flow = styled.div`
  display: grid;
  gap: var(--space-3);
  min-width: 520px;
  font-size: var(--text-xs);
  line-height: var(--leading-ui);
  color: var(--color-text-muted);
`;

const Row = styled.div`
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  align-items: stretch;
  gap: var(--space-2);
`;

const Node = styled.div<{ $tone?: "focus" | "stop" }>`
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-bg);

  ${({ $tone }) =>
    $tone === "focus" &&
    `
    border-color: var(--color-border-strong);
    box-shadow: inset 3px 0 0 var(--color-text);
  `}
  ${({ $tone }) =>
    $tone === "stop" &&
    `
    border-style: dashed;
  `}
`;

const NodeTitle = styled.span`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1);
  font-size: var(--text-sm);
  font-weight: var(--weight-medium);
  color: var(--color-text);
`;

const Step = styled.span`
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
`;

const Connector = styled.div`
  display: flex;
  align-items: center;
  gap: var(--space-1);
  color: var(--color-text-muted);
`;

const Lane = styled.div`
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  align-items: start;
  gap: var(--space-2) var(--space-3);
`;

const LaneLabel = styled.span`
  padding-top: var(--space-2);
  font-weight: var(--weight-medium);
  color: var(--color-text);
`;

const List = styled.ul`
  margin: 0;
  padding-left: var(--space-4);

  li + li {
    margin-top: 2px;
  }
`;

/** An arrow between two boxes in a row, with what makes it happen. */
function Arrow({ label }: { label?: string }) {
  return (
    <Connector aria-hidden={!label || undefined}>
      <Icon icon={ArrowRight} size={14} />
      {label}
    </Connector>
  );
}

/** How one person's automatic email gets to them, with the statuses the Outbox shows on the way. */
function EmailJourney() {
  return (
    <Flow role="group" aria-label="How an automatic email reaches one person">
      <Row style={{ gridTemplateColumns: "1fr auto 1fr auto 1.2fr auto 1fr" }}>
        <Node>
          <NodeTitle>1. Something happens</NodeTitle>
          They join, refer a friend, get a tag, cancel, or a set date arrives.
        </Node>
        <Arrow />
        <Node>
          <NodeTitle>2. Potluck waits</NodeTitle>
          Within 24 hours, or the delay you chose (like 3 days or 11 months).
        </Node>
        <Arrow />
        <Node $tone="focus">
          <NodeTitle>3. In the Outbox</NodeTitle>
          <span>
            <Badge>Scheduled</Badge> if the email sends on its own.
          </span>
          <span>
            <Badge $variant="warning">Waiting for review</Badge> if it waits for approval.
          </span>
        </Node>
        <Arrow />
        <Node>
          <NodeTitle>4. Sent</NodeTitle>
          In the next daily send, at about 10:30 am.
        </Node>
      </Row>
      <Lane>
        <LaneLabel>
          <Step>
            <Icon icon={CornerDownRight} size={14} />
            While it waits
          </Step>
        </LaneLabel>
        <Row>
          <Node>
            <NodeTitle>You approve it</NodeTitle>
            It becomes Scheduled and goes in the next send.
          </Node>
          <Node>
            <NodeTitle>You edit it</NodeTitle>
            <span>
              Marked <Badge>Edited</Badge>. It keeps your words even if the automatic email changes.
            </span>
          </Node>
          <Node>
            <NodeTitle>
              Its day passes <Badge $variant="warning">2 days late</Badge>
            </NodeTitle>
            It still waits for you. Nothing is sent without approval.
          </Node>
        </Row>
      </Lane>
      <Lane>
        <LaneLabel>
          <Step>
            <Icon icon={CornerDownRight} size={14} />
            It stops if
          </Step>
        </LaneLabel>
        <Row>
          <Node $tone="stop">
            <NodeTitle>
              <Badge $variant="danger">Not sent</Badge>
            </NodeTitle>
            <List>
              <li>You select Delete email</li>
              <li>They unsubscribe (unless it&apos;s a required notice)</li>
              <li>They no longer match Who gets it</li>
              <li>The automatic email is unpublished or moved to trash</li>
            </List>
          </Node>
          <Node $tone="stop">
            <NodeTitle>
              <Badge $variant="danger">Couldn&apos;t send</Badge>
            </NodeTitle>
            Potluck tried 3 times and stopped. It shows in the Couldn&apos;t send tab and the bell.
          </Node>
        </Row>
      </Lane>
    </Flow>
  );
}

/** What happens at the daily send, and what "approve before 10:30" means. */
function DailySend() {
  return (
    <Flow role="group" aria-label="What happens each day at about 10:30 am">
      <Row style={{ gridTemplateColumns: "1fr auto 1.3fr auto 1fr" }}>
        <Node>
          <NodeTitle>Before 10:30 am</NodeTitle>
          Anything you approve now goes out today.
        </Node>
        <Arrow />
        <Node $tone="focus">
          <NodeTitle>
            <Icon icon={Clock} size={16} />
            About 10:30 am: the daily send
          </NodeTitle>
          <List>
            <li>Sends every Scheduled email due today or earlier</li>
            <li>Tries failed emails again (3 tries in all)</li>
            <li>Sends each admin their email alerts</li>
          </List>
        </Node>
        <Arrow />
        <Node>
          <NodeTitle>After 10:30 am</NodeTitle>
          Anything you approve now goes out tomorrow. There&apos;s no way to send sooner.
        </Node>
      </Row>
    </Flow>
  );
}

/** The four states a person can be in, and what moves them between them. */
function PersonStates() {
  return (
    <Flow role="group" aria-label="What unsubscribe, cancel and delete each do to a person">
      <Row style={{ gridTemplateColumns: "1fr auto 1fr" }}>
        <Node $tone="focus">
          <NodeTitle>Member</NodeTitle>
          Gets SDC&apos;s emails. Can vote. Shows in People.
        </Node>
        <Arrow label="Unsubscribe" />
        <Node>
          <NodeTitle>
            Member, <Badge>Unsubscribed</Badge>
          </NodeTitle>
          Still a member and can vote. Gets only required notices, like the AGM notice. Resubscribe undoes it.
        </Node>
      </Row>
      <Connector style={{ paddingLeft: "var(--space-4)" }}>
        <Icon icon={ArrowDown} size={14} />
        Cancel membership
      </Connector>
      <Row style={{ gridTemplateColumns: "1fr auto 1fr" }}>
        <Node>
          <NodeTitle>
            <Badge $variant="warning">Cancelled</Badge>
          </NodeTitle>
          Membership and voting end right away. PayPal stops. No refund. Stays in People with all their history. Joining
          again starts a new year.
        </Node>
        <Arrow label="Delete person" />
        <Node $tone="stop">
          <NodeTitle>Deleted</NodeTitle>
          Gone from People, with their tags, notes and activity. Can&apos;t be undone. Their payments stay in Payments as
          &quot;deleted person&quot;.
        </Node>
      </Row>
    </Flow>
  );
}

/** How someone joins online, and the detours that bring people to this guide. */
function JoinFlow() {
  return (
    <Flow role="group" aria-label="How someone joins online">
      <Row style={{ gridTemplateColumns: "1fr auto 1fr auto 1fr" }}>
        <Node>
          <NodeTitle>Join page</NodeTitle>
          From the website, a signup link or a QR code. They read your benefits, enter their name and email, and pick a
          tier.
        </Node>
        <Arrow />
        <Node>
          <NodeTitle>PayPal</NodeTitle>
          They pay on SDC&apos;s PayPal page. It renews every year.
        </Node>
        <Arrow />
        <Node $tone="focus">
          <NodeTitle>They&apos;re in</NodeTitle>
          Thank-you page, then People (with their tier) and Payments. Welcome emails start.
        </Node>
      </Row>
      <Lane>
        <LaneLabel>
          <Step>
            <Icon icon={CornerDownRight} size={14} />
            Detours
          </Step>
        </LaneLabel>
        <Row>
          <Node $tone="stop">
            <NodeTitle>They cancel on PayPal</NodeTitle>
            They&apos;re back on the join page with their details kept. Nothing is created.
          </Node>
          <Node $tone="stop">
            <NodeTitle>Their email is already in Potluck</NodeTitle>
            Same person, now paying online, with the new tier. No duplicate.
          </Node>
          <Node $tone="stop">
            <NodeTitle>PayPal is slow</NodeTitle>
            They can take a few minutes to show up in People and Payments.
          </Node>
        </Row>
      </Lane>
    </Flow>
  );
}

export const DIAGRAMS: Record<string, React.ComponentType> = {
  "email-journey": EmailJourney,
  "daily-send": DailySend,
  "person-states": PersonStates,
  "join-flow": JoinFlow,
};
