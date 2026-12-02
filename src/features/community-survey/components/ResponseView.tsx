"use client";

import * as React from "react";
import { styled } from "next-yak";
import { LogOut } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/Accordion";
import { Badge } from "@/components/ui/Badge";
import { Icon } from "@/components/ui/Icon";
import { ReadOnlyAnswers } from "@/features/intake/components/readOnly";
import { OTHER_CHOICE_ID as OTHER } from "../model";
import type { Answer, AnswerValue, Question, ResponseDetail, ResponseSummary } from "../model";
import { VisuallyHidden } from "./charts";
import { QuestionInput, toDraft, type Draft } from "./QuestionInput";
import { inviteText, isFinished, rankedOrder, shortDay, statusText } from "./responseText";

/*
 * One response as a record you can take in at a glance, then question by question.
 *
 * - Top: a strip with one segment per question (filled answered, outlined skipped, outlined with an end cap where
 *   they left, faint with an underline not reached),
 *   the count in words beside it, and small labelled facts (how long it took, where it came from, the version).
 * - Each question, like a filled-in form (Google Forms' individual response): its own block with its number in a
 *   gutter (matching the strip) and its title, then the answer in the public survey's own control, read-only.
 *   Choice questions show every option as the person saw them, theirs checked. A ranking shows their order, then
 *   what they left unranked as text. Their own words are text in a quiet block. Skipped and "Stopped here" are
 *   badges, never answer text.
 * - Choice labels come from the answer, so relabelling a choice later never rewrites what they saw.
 */

/* ---------- Summary ---------- */

const Summary = styled.div`
  /* Clears the accordion trigger in the person panel; reads as the body inset in the sheet. */
  padding-top: var(--space-2);
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding-bottom: var(--space-4);
  border-bottom: 1px solid var(--color-border);
`;

const StripRow = styled.div`
  display: flex;
  align-items: center;
  gap: var(--space-3);
  font-size: var(--text-sm);
  line-height: var(--leading-ui);
  color: var(--color-text-muted);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
`;

const Strip = styled.span`
  display: flex;
  flex: 1;
  gap: calc(var(--space-1) / 2);
  min-width: 0;
`;

/*
 * Shape, not only colour: answered is filled, skipped is an outline, where they left is an outline with a solid
 * cap at its start, and not reached is a faint fill with an underline (--color-border-strong, so it stays visible).
 */
const Segment = styled.span`
  flex: 1;
  height: var(--space-2);
  border-radius: var(--radius-sm);
  background: var(--color-bg-hover);
  box-shadow: inset 0 -1px 0 var(--color-border-strong);

  &[data-state="answered"] {
    background: var(--color-primary);
    box-shadow: none;
  }
  &[data-state="skipped"] {
    background: transparent;
    box-shadow: inset 0 0 0 1px var(--color-border-strong);
  }
  &[data-state="stopped"] {
    background: transparent;
    box-shadow:
      inset 0 0 0 1px var(--color-border-strong),
      inset var(--space-1) 0 0 0 var(--color-border-strong);
  }
`;

const Facts = styled.dl`
  display: flex;
  flex-wrap: wrap;
  column-gap: var(--space-6);
  row-gap: var(--space-2);
  margin: 0;

  & > div {
    display: flex;
    flex-direction: column;
    gap: calc(var(--space-1) / 2);
  }
  & dt {
    font-size: var(--text-xs);
    line-height: var(--leading-ui);
    color: var(--color-text-muted);
  }
  & dd {
    margin: 0;
    font-size: var(--text-sm);
    line-height: var(--leading-ui);
    color: var(--color-text);
  }
`;

/* ---------- Questions ---------- */

const Pairs = styled.ol`
  margin: 0;
  padding: 0;
  list-style: none;

  & > li {
    display: grid;
    grid-template-columns: var(--space-5) minmax(0, 1fr);
    column-gap: var(--space-2);
    padding: var(--space-5) 0;
    border-bottom: 1px solid var(--color-border);
  }
  & > li:last-child {
    border-bottom: 0;
    padding-bottom: 0;
  }
`;

const QuestionNumber = styled.span`
  font-size: var(--text-md);
  line-height: var(--leading-body);
  color: var(--color-text-muted);
  font-variant-numeric: tabular-nums;
`;

const Body = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-3);
  min-width: 0;
  font-size: var(--text-md);
  line-height: var(--leading-body);
  overflow-wrap: anywhere;

  & > * {
    max-width: 100%;
  }
`;

const Prompt = styled.p`
  margin: 0;
  font-size: var(--text-sm);
  line-height: var(--leading-body);
  color: var(--color-text-muted);
`;

/* The question's title, as the survey shows it above its control. */
const QuestionTitle = styled.p`
  margin: 0;
  font-size: var(--text-md);
  font-weight: var(--weight-medium);
  line-height: var(--leading-body);
  color: var(--color-text);
`;

/* Their own words: a quiet block, line breaks kept. */
const OwnWords = styled.p`
  align-self: stretch;
  margin: 0;
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-md);
  background: var(--color-bg-hover);
  color: var(--color-text);
  white-space: pre-wrap;
`;

/*
 * The public survey's own controls, frozen: `inert` takes them out of the tab order and pointer, so nothing looks
 * or acts clickable (no hover lift, no drag). Inert content is also hidden from screen readers, so each answer
 * carries a visually hidden text version beside it. ReadOnlyAnswers puts the intake parts in their read-only state:
 * the ranking without its hint, drag handle and arrows (the order is the answer, not something to change), check
 * boxes and "Other" text that can't change. The kit's cards don't replay their entrance on every open.
 */
const Frozen = styled.div`
  align-self: stretch;

  && * {
    animation: none;
  }
  & li {
    overflow-wrap: anywhere;
  }
`;

const Unranked = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  color: var(--color-text-muted);
`;

const UnrankedLabel = styled.p`
  margin: var(--space-1) 0 0;
  font-size: var(--text-xs);
  line-height: var(--leading-ui);
`;

const UnrankedList = styled.ul`
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  margin: 0;
  padding: 0;
  list-style: none;
`;

const Meta = styled.span`
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  column-gap: var(--space-2);
  row-gap: var(--space-1);
`;

/* ---------- Helpers ---------- */

type QuestionState = "answered" | "skipped" | "stopped" | "unreached";

function isEmpty(answer: Answer): boolean {
  const v = answer.value;
  if (!v) return true;
  switch (v.kind) {
    case "text":
      return !v.text.trim();
    case "choice":
      return !v.choice;
    case "choices":
      return v.choices.length === 0;
    case "rank":
      return v.ranked.length === 0 && !v.other;
  }
}

function questionStates(response: ResponseDetail, byQuestion: Map<string, Answer>): QuestionState[] {
  const stop = response.completedAt ? Infinity : (response.stoppedAt ?? response.answers.length + 1);
  return response.questions.map((q, i) => {
    const answer = byQuestion.get(q.id);
    if (answer) return isEmpty(answer) ? "skipped" : "answered";
    if (i + 1 === stop) return "stopped";
    return i + 1 > stop ? "unreached" : "skipped";
  });
}

/** "6 min", "1 h 20 min", "3 days". Null when it can't be worked out. */
function duration(from: string, to: string): string | null {
  const minutes = Math.round((new Date(to).getTime() - new Date(from).getTime()) / 60_000);
  if (!Number.isFinite(minutes) || minutes < 0) return null;
  if (minutes < 1) return "Under a minute";
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 60 * 24) {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return m ? `${h} h ${m} min` : `${h} h`;
  }
  const days = Math.round(minutes / (60 * 24));
  return days === 1 ? "1 day" : `${days} days`;
}

/** The wording they saw: the answer's label, else the question's, else the id. */
function choiceLabel(question: Question, answer: Answer, id: string, other?: string): string {
  if (id === OTHER) return other ? `Other: ${other}` : "Other";
  return answer.labels[id] ?? question.choices.find((c) => c.id === id)?.label ?? id;
}

/** Every option they could pick, in the order asked, plus any they picked that's since gone. "Other" isn't listed. */
function optionIds(question: Question, picked: string[]): string[] {
  const ids = question.choices.map((c) => c.id);
  for (const id of picked) if (id !== OTHER && !ids.includes(id)) ids.push(id);
  return ids;
}

/**
 * The question as this person saw it, for the public survey's controls: the choices carry the wording they saw,
 * and "Other" shows when the question offered it or they used it. A ranking lists only what they ranked, in order,
 * Other in its place as a row with their words.
 */
function asTheySawIt(question: Question, answer: Answer, value: Exclude<AnswerValue, { kind: "text" }>): Question {
  if (value.kind === "rank")
    return { ...question, choices: rankedOrder(value).map((id) => ({ id, label: choiceLabel(question, answer, id, value.other) })), allowOther: false };
  const ids = optionIds(question, value.kind === "choice" ? (value.choice ? [value.choice] : []) : value.choices);
  const usedOther = value.kind === "choice" ? value.choice === OTHER : value.choices.includes(OTHER);
  return {
    ...question,
    choices: ids.map((id) => ({ id, label: choiceLabel(question, answer, id) })),
    allowOther: question.allowOther || usedOther,
  };
}

/** The frozen control's state. A ranking keeps Other in the order, where the public control's draft leaves it out. */
function frozenDraft(shown: Question, value: Exclude<AnswerValue, { kind: "text" }>): Draft {
  return value.kind === "rank" ? { kind: "rank", ranked: rankedOrder(value), other: "" } : toDraft(shown, value);
}

/** The answer in words, for screen readers: the frozen controls are hidden from them. */
function spokenAnswer(question: Question, answer: Answer, value: Exclude<AnswerValue, { kind: "text" }>): string {
  switch (value.kind) {
    case "choice":
      return `Picked: ${value.choice ? choiceLabel(question, answer, value.choice, value.other) : ""}`;
    case "choices":
      return `Picked: ${value.choices.map((id) => choiceLabel(question, answer, id, value.other)).join(", ")}`;
    case "rank": {
      const rows = rankedOrder(value).map((id) => choiceLabel(question, answer, id, value.other));
      return `Ranked: ${rows.map((text, i) => `${i + 1}. ${text}`).join(", ")}`;
    }
  }
}

/* ---------- Answers ---------- */

const SKIPPED = <Badge>Skipped</Badge>;

/** What's left out of a ranking, as text under it: the public control would number these as if ranked. */
function NotRanked({ question, answer, ranked }: { question: Question; answer: Answer; ranked: string[] }) {
  const taken = new Set(ranked);
  const rest = question.choices.filter((c) => !taken.has(c.id));
  if (rest.length === 0) return null;
  return (
    <Unranked>
      <UnrankedLabel>Not ranked</UnrankedLabel>
      <UnrankedList>
        {rest.map((c) => (
          <li key={c.id}>{choiceLabel(question, answer, c.id)}</li>
        ))}
      </UnrankedList>
    </Unranked>
  );
}

/** Their answer in the survey's own control, read-only: their choices checked, their ranking in order, their words as text. */
function AnswerBody({ question, answer, headingId }: { question: Question; answer: Answer; headingId: string }) {
  const value = answer.value;
  if (!value || isEmpty(answer)) return SKIPPED;
  if (value.kind === "text") return <OwnWords>{value.text}</OwnWords>;

  const shown = asTheySawIt(question, answer, value);
  return (
    <>
      <Frozen inert>
        <ReadOnlyAnswers>
          <QuestionInput question={shown} draft={frozenDraft(shown, value)} onChange={() => {}} headingId={headingId} />
        </ReadOnlyAnswers>
      </Frozen>
      <VisuallyHidden>{spokenAnswer(question, answer, value)}</VisuallyHidden>
      {value.kind === "rank" && <NotRanked question={question} answer={answer} ranked={value.ranked} />}
    </>
  );
}

function SummaryBlock({ response, states }: { response: ResponseDetail; states: QuestionState[] }) {
  const answered = states.filter((s) => s === "answered").length;
  // Only a finished response took a time. When it can't be worked out (a clock out of step), say so, not nothing.
  const took = response.completedAt ? duration(response.startedAt, response.completedAt) : null;
  return (
    <Summary>
      <StripRow>
        <Strip aria-hidden="true">
          {states.map((state, i) => (
            <Segment key={i} data-state={state} />
          ))}
        </Strip>
        <span>
          {answered} of {states.length} answered
        </span>
      </StripRow>
      <Facts>
        {response.completedAt && (
          <div>
            <dt>Took</dt>
            <dd>
              {took ?? (
                <>
                  <span aria-hidden="true">—</span>
                  <VisuallyHidden>Not available</VisuallyHidden>
                </>
              )}
            </dd>
          </div>
        )}
        <div>
          <dt>Source</dt>
          <dd>{inviteText(response)}</dd>
        </div>
        <div>
          <dt>Version</dt>
          <dd>{response.versionNumber}</dd>
        </div>
      </Facts>
    </Summary>
  );
}

/* ---------- Exports ---------- */

/**
 * For a header: the status as a badge (the same one the list shows) and the day. With `source`, also the invite
 * and version, so a person's responses can be told apart before they're opened.
 */
export function ResponseMeta({ response, source = false }: { response: ResponseSummary; source?: boolean }) {
  const day = shortDay(response.completedAt ?? response.lastActivityAt);
  return (
    <Meta>
      <Badge $variant={isFinished(response) ? "success" : "neutral"}>{statusText(response)}</Badge>
      <span>{source ? `${day} · ${inviteText(response)} · version ${response.versionNumber}` : day}</span>
    </Meta>
  );
}

/** One question as its own block: the title, then their answer in the question's own control. */
function QuestionBlock({ number, question, answer, state }: { number: number; question: Question; answer?: Answer; state: QuestionState }) {
  const headingId = React.useId();
  return (
    <li>
      <QuestionNumber aria-hidden="true">{number}</QuestionNumber>
      <Body>
        <QuestionTitle id={headingId}>
          <VisuallyHidden>Question {number}: </VisuallyHidden>
          {question.prompt}
        </QuestionTitle>
        {answer ? (
          <AnswerBody question={question} answer={answer} headingId={headingId} />
        ) : state === "stopped" ? (
          <Badge>
            <Icon icon={LogOut} size={12} />
            Stopped here
          </Badge>
        ) : (
          SKIPPED
        )}
      </Body>
    </li>
  );
}

export function ResponseView({ response }: { response: ResponseDetail }) {
  const byQuestion = new Map(response.answers.map((a) => [a.questionId, a]));
  const states = questionStates(response, byQuestion);

  return (
    <div>
      <SummaryBlock response={response} states={states} />
      <Pairs>
        {response.questions.map((question, i) => {
          const state = states[i];
          if (state === "unreached") return null;
          return <QuestionBlock key={question.id} number={i + 1} question={question} answer={byQuestion.get(question.id)} state={state} />;
        })}
      </Pairs>
    </div>
  );
}

/** Every response a person gave, newest first. The latest is open; older ones are rows that open on a click. */
export function PersonSurveyResponses({ responses }: { responses: ResponseDetail[] }) {
  if (responses.length === 0) return <Prompt>No answers yet</Prompt>;
  const sorted = [...responses].sort((a, b) => (a.lastActivityAt < b.lastActivityAt ? 1 : -1));

  return (
    <Accordion type="single" collapsible defaultValue={sorted[0].id}>
      {sorted.map((response) => (
        <AccordionItem key={response.id} value={response.id}>
          <AccordionTrigger>
            <ResponseMeta response={response} source />
          </AccordionTrigger>
          <AccordionContent>
            <ResponseView response={response} />
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}
