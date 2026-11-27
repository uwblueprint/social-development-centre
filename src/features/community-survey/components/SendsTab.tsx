"use client";

import * as React from "react";
import { styled } from "next-yak";
import { rate, type Funnel, type SendsInsights, type TimingBucket } from "../model";
import { AnswerBar, Figure, FigureMuted, FunnelChart, MarkedRows, Panel, formatCount, percent, type FunnelStep, type MarkedItem } from "./charts";

const OPENED_HINT = "Some email apps open emails and links automatically, so this might be higher than the actual count";

/** Sent, opened, started, finished, with what the people who stopped didn't do between the steps. */
function stepsOf(f: Funnel): FunnelStep[] {
  return [
    { key: "sent", label: "Sent", count: f.sent },
    { key: "opened", label: "Opened", count: f.opened, dropped: "didn’t open", hint: OPENED_HINT },
    { key: "started", label: "Started", count: f.started, dropped: "didn’t start" },
    { key: "finished", label: "Finished", count: f.finished, dropped: "didn’t finish" },
  ];
}

const Title = styled.h2`
  margin: 0;
  font-size: var(--text-md);
  font-weight: var(--weight-medium);
  line-height: var(--leading-heading);
`;

const Stack = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  min-width: 0;
`;

/* ---------- By membership duration ---------- */

/** Each group's bar is its own finished-of-sent rate. Under MIN_GROUP people, the count alone: one person would swing it. */
function durationItems(buckets: TimingBucket[]): MarkedItem[] {
  return buckets.map((b) => {
    const r = rate(b.finished, b.sent);
    return {
      key: b.label,
      label: b.label,
      bar: <AnswerBar fraction={r} />,
      value:
        r === null ? (
          <Figure>
            <span>{formatCount(b.sent)} sent</span>
          </Figure>
        ) : (
          <Figure>
            <span>{percent(r)}</span>
            <FigureMuted>
              {formatCount(b.finished)} of {formatCount(b.sent)}
            </FigureMuted>
          </Figure>
        ),
    };
  });
}

/* ---------- The tab ---------- */

const DURATION_TITLE = "Finished by membership duration";

/** The funnel from sent to finished with the drop-off between steps, and finished by how long people have been members. */
export function SendsTab({ data }: { data: SendsInsights }) {
  return (
    <Stack>
      <Panel>
        <Title>Sent to finished</Title>
        <FunnelChart steps={stepsOf(data.total)} label="Sent to finished" />
      </Panel>
      <Panel>
        <Title>{DURATION_TITLE}</Title>
        <MarkedRows items={durationItems(data.byTenure)} label={DURATION_TITLE} />
      </Panel>
    </Stack>
  );
}
