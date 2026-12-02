"use client";

import * as React from "react";
import Link from "next/link";
import { styled } from "next-yak";
import { ChartNoAxesColumn, ChevronDown, Flag } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/Collapsible";
import { Icon } from "@/components/ui/Icon";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/Popover";
import { formatDate } from "@/lib/date";
import { MIN_GROUP, OTHER_CHOICE_ID as OTHER_ID, type AnswersInsights, type ChoiceCount, type QuestionInsight, type TextAnswer } from "../model";
import { surveyHref, type SurveyView } from "../url";
import { MarkedRows, Panel, RETIRED_SHADE, RankList, AnswerBar, Swatch, WholeBar, formatCount, oneFigure, shade, shareOf, type MarkedItem } from "./charts";

/** A question is flagged when more than this share of the people who didn't finish stopped on it. */
const FLAG_SHARE = 0.5;
/** Free text and "Other" answers shown before "Show all". */
const TEXTS_SHOWN = 3;
/** Ranked choices shown before "Show all": a short list shows whole. */
const RANKS_SHOWN = 10;
/** The colour of "Other": it isn't one of the listed choices, so it sits outside their scale. */
const OTHER_SHADE = "var(--chart-neutral)";

const seconds = (n: number) => (n < 90 ? `${n} sec` : `${Math.round(n / 60)} min`);

const Muted = styled.p`
  margin: 0;
  font-size: var(--text-sm);
  line-height: var(--leading-ui);
  color: var(--color-text-muted);
`;

/* ---------- One question ---------- */

const Heading = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  min-width: 0;
`;

/* The question, then the flag and the stats icon at the right. On a phone the flag drops under the question. */
const TitleRow = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  grid-template-areas: "prompt flag stats";
  align-items: start;
  gap: var(--space-2) var(--space-3);

  @media (max-width: 767px) {
    grid-template-columns: minmax(0, 1fr) auto;
    grid-template-areas: "prompt stats" "flag flag";
  }
`;

const FlagSlot = styled.span`
  grid-area: flag;
  display: flex;
`;

/* The flag opens the people who stopped on this question, the same as "Stopped here" in its stats. */
const FlagLink = styled(Link)`
  display: inline-flex;
  border-radius: var(--radius-sm);
  text-decoration: none;

  &:hover > span {
    text-decoration-line: underline;
    text-decoration-thickness: 1px;
    text-underline-offset: 0.2em;
  }
  &:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
  }
  & > span {
    cursor: pointer;
  }
`;

const StatsSlot = styled.span`
  grid-area: stats;
  display: flex;
`;

const Prompt = styled.h3`
  grid-area: prompt;
  min-width: 0;
  margin: 0;
  font-size: var(--text-md);
  font-weight: var(--weight-medium);
  line-height: var(--leading-heading);
  overflow-wrap: anywhere;
`;

/* A question many people stop on: the warning edge goes with the flag's icon and words, never alone. */
/* Tight from the question to its answers; the room goes between the questions instead. */
const QuestionPanel = styled(Panel)`
  &&&& {
    gap: var(--space-3);
  }
`;

const FlaggedPanel = styled(QuestionPanel)`
  &&&&& {
    box-shadow: inset 0 0 0 1px var(--color-warning);
  }
`;

/* A small icon at the right of the question opens its stats. */
const StatsTrigger = styled(Button)`
  &&& {
    width: var(--space-6);
    height: var(--space-6);
    padding: 0;
    margin: calc(var(--space-1) * -1) calc(var(--space-1) * -1) 0 0;
    color: var(--color-text-muted);
  }
`;

/** A click or tap: focus stays where it is, so no ring shows (keyboard arrival still moves focus in and back). */
const byPointer = () => typeof document !== "undefined" && document.documentElement.dataset.inputModality === "pointer";

const StatsHeading = styled.h4`
  margin: 0 0 var(--space-3);
  font-size: var(--text-sm);
  font-weight: var(--weight-medium);
  line-height: var(--leading-ui);
`;

/** How long the stats stay open after the pointer leaves, so it can cross the gap into them. */
const HOVER_GRACE_MS = 150;

/**
 * The question's stats: open on hover (pointer), and on click, tap, Enter or Space, which also moves focus inside
 * so the links can be reached by keyboard. Escape or a click outside closes them.
 */
function QuestionStats({ item, view }: { item: QuestionInsight; view: SurveyView }) {
  const [open, setOpen] = React.useState(false);
  const byHover = React.useRef(false);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const content = React.useRef<HTMLDivElement>(null);
  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  React.useEffect(() => cancel, []);
  const enter = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    cancel();
    if (!open) {
      byHover.current = true;
      setOpen(true);
    }
  };
  const leave = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse" || !byHover.current) return;
    cancel();
    timer.current = setTimeout(() => setOpen(false), HOVER_GRACE_MS);
  };
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        byHover.current = false;
        setOpen(next);
      }}
    >
      <PopoverTrigger asChild>
        <StatsTrigger
          type="button"
          $variant="ghost"
          $size="sm"
          aria-label="Stats for nerds"
          onPointerEnter={enter}
          onPointerLeave={leave}
          onClick={(e) => {
            // Open from hover: a click keeps it open and moves focus in, instead of closing it.
            if (byHover.current) {
              e.preventDefault();
              byHover.current = false;
              cancel();
              setOpen(true);
              if (!byPointer()) (content.current?.querySelector<HTMLElement>("a") ?? content.current)?.focus();
            }
          }}
        >
          <Icon icon={ChartNoAxesColumn} size={16} />
        </StatsTrigger>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        showClose={false}
        onPointerEnter={enter}
        onPointerLeave={leave}
        onOpenAutoFocus={(e) => {
          if (byHover.current || byPointer()) e.preventDefault();
        }}
        onCloseAutoFocus={(e) => {
          if (byPointer()) e.preventDefault();
        }}
      >
        <div ref={content} tabIndex={-1} aria-label="Stats for nerds" style={{ outline: "none" }}>
          <StatsHeading>Stats for nerds</StatsHeading>
          <QuestionHealthDetails item={item} view={view} />
        </div>
      </PopoverContent>
    </Popover>
  );
}

const Health = styled.dl`
  display: grid;
  grid-template-columns: 1fr auto;
  gap: var(--space-2) var(--space-5);
  margin: 0;
  font-size: var(--text-sm);
  line-height: var(--leading-ui);

  & dt {
    color: var(--color-text-muted);
  }
  & dd {
    margin: 0;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
`;

const HealthLink = styled(Link)`
  border-radius: var(--radius-sm);
  color: inherit;

  &:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
  }
`;

function QuestionHealthDetails({ item, view }: { item: QuestionInsight; view: SurveyView }) {
  const { health, question } = item;
  const link = (count: number, patch: Partial<SurveyView>) =>
    count > 0 ? <HealthLink href={surveyHref(view, { tab: "responses", ...patch })}>{formatCount(count)}</HealthLink> : formatCount(count);
  return (
    <Health aria-label={`About “${question.prompt}”`}>
      <dt>Reached</dt>
      <dd>{formatCount(health.reached)}</dd>
      <dt>Answered</dt>
      <dd>{link(health.answered, { question: question.id })}</dd>
      {!question.required && (
        <>
          <dt>Skipped</dt>
          <dd>{formatCount(health.skipped)}</dd>
        </>
      )}
      <dt>Stopped here</dt>
      <dd>{link(health.leftHere, { leftAt: question.id, status: "unfinished" })}</dd>
      <dt>Median time</dt>
      <dd>{health.medianSeconds === null ? "Not enough answers yet" : seconds(health.medianSeconds)}</dd>
    </Health>
  );
}

/**
 * The version this question's chart shows: the one picked, or the newest it's in. Links into Responses carry it,
 * so they never land on a version without the question.
 */
function shownVersion(item: QuestionInsight, view: SurveyView): number | null {
  if (view.version !== null && item.versions.includes(view.version)) return view.version;
  return item.versions.length ? Math.max(...item.versions) : view.version;
}

function QuestionSection({ item, view: shown, unfinished }: { item: QuestionInsight; view: SurveyView; unfinished: number }) {
  const { question, health } = item;
  const view = { ...shown, version: shownVersion(item, shown) };
  const flagged = unfinished >= MIN_GROUP && health.leftHere >= MIN_GROUP && health.leftHere / unfinished > FLAG_SHARE;
  const headingId = React.useId();
  const Shell = flagged ? FlaggedPanel : QuestionPanel;
  return (
    <Shell role="region" aria-labelledby={headingId}>
      <Heading>
        <TitleRow>
          <Prompt id={headingId}>{question.prompt}</Prompt>
          {flagged && (
            <FlagSlot>
              <FlagLink href={surveyHref(view, { tab: "responses", leftAt: question.id, status: "unfinished" })}>
                <Badge $variant="warning">
                  <Icon icon={Flag} size={14} />
                  Many people stop here
                </Badge>
              </FlagLink>
            </FlagSlot>
          )}
          <StatsSlot>
            <QuestionStats item={item} view={view} />
          </StatsSlot>
        </TitleRow>
      </Heading>
      <Answers item={item} view={view} />
    </Shell>
  );
}

/* Each type draws its own picture, so the chart says what kind of question it was. */
function Answers({ item, view }: { item: QuestionInsight; view: SurveyView }) {
  const { question, health } = item;
  if (health.answered === 0) return <Muted>No answers yet</Muted>;
  switch (question.type) {
    case "ranking":
      return <Ranks item={item} />;
    case "single_choice":
      return <OneChoice item={item} view={view} />;
    case "multi_choice":
      return <Choices item={item} view={view} />;
    default:
      return <Texts texts={item.texts ?? []} view={view} />;
  }
}

/* ---------- One choice: a single bar split into parts that add up to everyone ---------- */

/** Whole percentages that add up to exactly 100 (largest remainder), or nulls under MIN_GROUP. */
function sharesOfWhole(counts: number[], total: number): (number | null)[] {
  if (total < MIN_GROUP) return counts.map(() => null);
  const exact = counts.map((c) => (c / total) * 100);
  const whole = exact.map((e) => Math.floor(e));
  let left = 100 - whole.reduce((a, b) => a + b, 0);
  const byRemainder = exact.map((e, i) => ({ i, rest: e - Math.floor(e) })).sort((a, b) => b.rest - a.rest);
  for (const { i } of byRemainder) {
    if (left <= 0) break;
    whole[i] += 1;
    left -= 1;
  }
  return whole;
}

const people = (n: number) => `${formatCount(n)} ${n === 1 ? "person" : "people"}`;

function OneChoice({ item, view }: { item: QuestionInsight; view: SurveyView }) {
  const { question } = item;
  const all = item.choices ?? [];
  const other = all.find((c) => c.choiceId === OTHER_ID);
  const listed = all.filter((c) => c.choiceId !== OTHER_ID).sort((a, b) => b.count - a.count);
  const parts = other ? [...listed, other] : listed;
  // Each person picked one, so the parts make up everyone who answered.
  const total = parts.reduce((sum, c) => sum + c.count, 0);
  const pcts = sharesOfWhole(
    parts.map((c) => c.count),
    total,
  );
  const live = listed.filter((c) => !c.retired).length;
  let step = 0;
  const colors = parts.map((c) => (c.choiceId === OTHER_ID ? OTHER_SHADE : c.retired ? RETIRED_SHADE : shade(step++, live)));
  const items: MarkedItem[] = listed.map((c, i) => ({
    key: c.choiceId,
    label: c.label,
    marker: <Swatch color={colors[i]} />,
    value: oneFigure(c.count, total, pcts[i]),
    description: people(c.count),
    retired: c.retired,
    href: c.count > 0 ? surveyHref(view, { tab: "responses", question: question.id, choice: c.choiceId }) : undefined,
  }));
  return (
    <>
      <WholeBar parts={parts.map((c, i) => ({ key: c.choiceId, count: c.count, color: colors[i] }))} />
      <MarkedRows items={items} label={`Answers to “${question.prompt}”`} />
      {other && other.count > 0 && (
        <OtherAnswers
          other={other}
          figureNode={oneFigure(other.count, total, pcts[parts.length - 1])}
          marker={<Swatch color={OTHER_SHADE} />}
          texts={item.texts ?? []}
          view={view}
          questionId={question.id}
        />
      )}
    </>
  );
}

/* ---------- Several choices: a bar each, as a share of the people who answered ---------- */

function Choices({ item, view }: { item: QuestionInsight; view: SurveyView }) {
  const { question, health } = item;
  // Several choices can be picked, so each share is of the people who answered, and the bars can add up past 100%.
  const total = health.answered;
  const all = item.choices ?? [];
  const other = all.find((c) => c.choiceId === OTHER_ID);
  const listed = all.filter((c) => c.choiceId !== OTHER_ID).sort((a, b) => b.count - a.count);
  const items: MarkedItem[] = listed.map((c: ChoiceCount) => ({
    key: c.choiceId,
    label: c.label,
    value: oneFigure(c.count, total),
    bar: <AnswerBar fraction={shareOf(c.count, total)} retired={c.retired} />,
    description: people(c.count),
    retired: c.retired,
    href: c.count > 0 ? surveyHref(view, { tab: "responses", question: question.id, choice: c.choiceId }) : undefined,
  }));
  return (
    <>
      <MarkedRows items={items} label={`Answers to “${question.prompt}”`} />
      {other && other.count > 0 && (
        <OtherAnswers
          other={other}
          figureNode={oneFigure(other.count, total)}
          bar={<AnswerBar fraction={shareOf(other.count, total)} />}
          texts={item.texts ?? []}
          view={view}
          questionId={question.id}
        />
      )}
    </>
  );
}

const OtherTrigger = styled(CollapsibleTrigger)`
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  width: 100%;
  padding: var(--space-1) 0;
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text);
  font: inherit;
  font-size: var(--text-sm);
  line-height: var(--leading-ui);
  text-align: left;
  cursor: pointer;
  transition: background var(--duration-fast) var(--ease-out);

  &:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
  }
`;

const OtherTop = styled.span`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
`;

const OtherName = styled.span`
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  text-decoration-thickness: 1px;
  text-underline-offset: 0.2em;

  ${OtherTrigger}:hover & {
    text-decoration-line: underline;
  }

  & > svg {
    transition: transform var(--duration) var(--ease-out);
  }
  ${OtherTrigger}[data-state="open"] & > svg {
    transform: rotate(180deg);
  }
`;

/* Lines the word "Other" up with the labels beside their swatches above it. */
const OtherMarker = styled.span`
  display: inline-flex;
  margin-right: var(--space-1);

  & > span {
    margin-top: 0;
  }
`;

const Typed = styled.ul`
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin: 0;
  padding: var(--space-1) var(--space-2) var(--space-2) var(--space-4);
  list-style: none;
  border-left: 1px solid var(--color-border);
  margin-left: var(--space-2);
`;

/** "Other" sits last and collapsed: the count shows, and what people typed is one click away. */
function OtherAnswers({
  other,
  figureNode,
  marker,
  bar,
  texts,
  view,
  questionId,
}: {
  other: ChoiceCount;
  figureNode: React.ReactNode;
  /** A swatch, when Other is a part of one whole bar. */
  marker?: React.ReactNode;
  /** Its own bar, when each choice has one. */
  bar?: React.ReactNode;
  texts: TextAnswer[];
  view: SurveyView;
  questionId: string;
}) {
  return (
    <Collapsible>
      <OtherTrigger>
        <OtherTop>
          <OtherName aria-label={`Other, ${people(other.count)}`}>
            {marker && <OtherMarker>{marker}</OtherMarker>}
            Other
            <Icon icon={ChevronDown} size={14} />
          </OtherName>
          {figureNode}
        </OtherTop>
        {bar}
      </OtherTrigger>
      <CollapsibleContent>
        <Typed aria-label={`What people typed for ${other.label || "Other"}`}>
          {texts.map((t) => (
            <li key={t.responseId}>
              <TextEntry answer={t} view={view} />
            </li>
          ))}
          {texts.length === 0 && (
            <li>
              <Muted>
                <HealthLink href={surveyHref(view, { tab: "responses", question: questionId, choice: OTHER_ID })}>See who chose Other</HealthLink>
              </Muted>
            </li>
          )}
        </Typed>
      </CollapsibleContent>
    </Collapsible>
  );
}

/* ---------- Ranking: in order of average rank, best first; the spread behind each average on hover ---------- */

function Ranks({ item }: { item: QuestionInsight }) {
  const { question } = item;
  const [all, setAll] = React.useState(false);
  const ranks = item.ranks ?? [];
  // Stable: choices without an average (under MIN_GROUP) keep their order, after the ones with one.
  // With no average at all there's no ranking to show, so the list goes A to Z instead.
  const ranked = ranks.some((r) => r.averageRank !== null);
  const sorted = ranked
    ? [...ranks].sort((a, b) => (a.averageRank ?? Infinity) - (b.averageRank ?? Infinity))
    : [...ranks].sort((a, b) => a.label.localeCompare(b.label, "en-CA"));
  const shown = all ? sorted : sorted.slice(0, RANKS_SHOWN);
  return (
    <>
      <div>
        <RankList
          label={ranked ? `Ranking for “${question.prompt}”, by average rank` : `Ranking for “${question.prompt}”`}
          ordered={ranked}
          rows={shown.map((r) => ({
            key: r.choiceId,
            label: r.label,
            average: r.averageRank,
            positions: r.rankedBy >= MIN_GROUP ? r.positions : undefined,
            retired: r.retired,
          }))}
        />
      </div>
      {sorted.length > RANKS_SHOWN && (
        <More>
          <Button type="button" $variant="ghost" $size="sm" onClick={() => setAll((v) => !v)} aria-expanded={all}>
            {all ? "Show fewer" : `Show all ${formatCount(sorted.length)}`}
          </Button>
        </More>
      )}
    </>
  );
}

/* ---------- Free text: quotes, newest first ---------- */

const TextList = styled.ul`
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
  margin: 0;
  padding: 0;
  list-style: none;

  & > li {
    padding: var(--space-1) 0 var(--space-1) var(--space-3);
    border-left: 2px solid var(--color-border-strong);
  }
`;

const Quote = styled.p`
  margin: 0;
  font-size: var(--text-md);
  line-height: var(--leading-body);
  overflow-wrap: anywhere;
  white-space: pre-wrap;
`;

const Byline = styled.span`
  font-size: var(--text-xs);
  line-height: var(--leading-ui);
  color: var(--color-text-muted);
`;

const Entry = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  min-width: 0;
`;

function TextEntry({ answer, view }: { answer: TextAnswer; view: SurveyView }) {
  return (
    <Entry>
      <Quote>{answer.text}</Quote>
      <Byline>
        {answer.personName?.trim() ? (
          <HealthLink href={surveyHref(view, { tab: "responses", response: answer.responseId })}>{answer.personName}</HealthLink>
        ) : (
          "Deleted person"
        )}{" "}
        · {formatDate(answer.answeredAt)}
      </Byline>
    </Entry>
  );
}

function Texts({ texts, view }: { texts: TextAnswer[]; view: SurveyView }) {
  const [all, setAll] = React.useState(false);
  const shown = all ? texts : texts.slice(0, TEXTS_SHOWN);
  return (
    <>
      <TextList aria-label="Newest answers first">
        {shown.map((t) => (
          <li key={t.responseId}>
            <TextEntry answer={t} view={view} />
          </li>
        ))}
      </TextList>
      {texts.length > TEXTS_SHOWN && (
        <More>
          <Button type="button" $variant="ghost" $size="sm" onClick={() => setAll((v) => !v)} aria-expanded={all}>
            {all ? "Show fewer" : `Show all ${formatCount(texts.length)}`}
          </Button>
        </More>
      )}
    </>
  );
}

/* The ghost button's text lines up with the title: pull it left by its own padding and border. */
const More = styled.div`
  display: flex;
  margin-left: calc(var(--space-3) * -1 - 1px);
`;

/* ---------- The tab ---------- */

const Sections = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-6);
  min-width: 0;
`;

/** One section per question, in survey order. The page handles "no answers yet" before it gets here. */
export function AnswersTab({ data, view }: { data: AnswersInsights; view: SurveyView }) {
  const { headline, questions } = data;
  const unfinished = Math.max(0, headline.started - headline.finished);
  return (
    <Sections>
      {questions.map((item) => (
        <QuestionSection key={item.question.id} item={item} view={view} unfinished={unfinished} />
      ))}
    </Sections>
  );
}
