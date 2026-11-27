"use client";

import { styled } from "next-yak";
import { Circle, CircleCheck, LogOut, Square, SquareCheck } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/Accordion";
import { Badge } from "@/components/ui/Badge";
import { Icon } from "@/components/ui/Icon";
import { OTHER_CHOICE_ID as OTHER } from "../model";
import type { Answer, Question, ResponseDetail, ResponseSummary } from "../model";
import { VisuallyHidden } from "./charts";
import { inviteText, isFinished, shortDay, statusText } from "./responseText";

/*
 * One response as a record you can take in at a glance, then question by question.
 *
 * - Top: a strip with one segment per question (filled answered, outlined skipped, outlined with an end cap where
 *   they left, faint with an underline not reached),
 *   the count in words beside it, and small labelled facts (how long it took, where it came from, the version).
 * - Each question: its number in a gutter (matching the strip), the question in muted text, then the answer
 *   drawn for its type. Choice questions show every option with theirs ticked and the rest muted, so the answer
 *   sits among what they could have picked. Ranking shows their order as rank chips, then what they left
 *   unranked. Their own words sit in a quiet block. Skipped and "Stopped here" are badges, never answer text.
 * - Question and answer share one size; weight and colour carry the hierarchy. Choice labels come from the
 *   answer, so relabelling a choice later never rewrites what they saw.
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
    padding: var(--space-4) 0;
    border-bottom: 1px solid var(--color-border);
  }
  & > li:last-child {
    border-bottom: 0;
    padding-bottom: 0;
  }
`;

const QuestionNumber = styled.span`
  font-size: var(--text-sm);
  line-height: var(--leading-body);
  color: var(--color-text-muted);
  font-variant-numeric: tabular-nums;
`;

const Body = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-2);
  min-width: 0;
  font-size: var(--text-sm);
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

const Options = styled.ul`
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  margin: 0;
  padding: 0;
  list-style: none;

  & > li {
    display: flex;
    align-items: flex-start;
    gap: var(--space-2);
    color: var(--color-text-muted);
  }
  & > li[data-picked] {
    color: var(--color-text);
    font-weight: var(--weight-medium);
  }
  /* The glyph is one line tall, so it centres on the first line of a wrapping option. */
  & > li > svg {
    flex: none;
    height: 1lh;
    color: var(--color-border-strong);
  }
  & > li[data-picked] > svg {
    color: var(--color-primary);
  }
`;

const RankItems = styled.ol`
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  margin: 0;
  padding: 0;
  list-style: none;

  & > li {
    display: flex;
    align-items: flex-start;
    gap: var(--space-2);
    color: var(--color-text);
    font-weight: var(--weight-medium);
  }
`;

const RankChip = styled.span`
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: calc(var(--space-4) + var(--space-1));
  height: calc(var(--space-4) + var(--space-1));
  /* Centres the chip on the first line of a wrapping choice. */
  margin-top: calc((1lh - var(--space-4) - var(--space-1)) / 2);
  border-radius: var(--radius-sm);
  background: var(--color-primary-subtle);
  color: var(--color-text);
  font-size: var(--text-xs);
  font-weight: var(--weight-medium);
  line-height: var(--leading-none);
  font-variant-numeric: tabular-nums;

  &[data-top] {
    background: var(--color-primary);
    color: var(--color-on-primary);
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

/* Indented to line up with the ranked choices' text, past the chip. */
const UnrankedList = styled.ul`
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  margin: 0;
  padding: 0 0 0 calc(var(--space-4) + var(--space-1) + var(--space-2));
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

/** Every option they could pick, in the order asked, plus any they picked that's since gone; "Other" last. */
function optionIds(question: Question, picked: string[]): string[] {
  const ids = question.choices.map((c) => c.id);
  for (const id of picked) if (id !== OTHER && !ids.includes(id)) ids.push(id);
  if (question.allowOther || picked.includes(OTHER)) ids.push(OTHER);
  return ids;
}

/* ---------- Answers ---------- */

const SKIPPED = <Badge>Skipped</Badge>;

function ChoiceOptions({
  question,
  answer,
  picked,
  other,
  multi,
}: {
  question: Question;
  answer: Answer;
  picked: string[];
  other?: string;
  multi: boolean;
}) {
  const chosen = new Set(picked);
  return (
    <Options>
      {optionIds(question, picked).map((id) => {
        const on = chosen.has(id);
        const glyph = multi ? (on ? SquareCheck : Square) : on ? CircleCheck : Circle;
        return (
          <li key={id} data-picked={on ? "" : undefined}>
            <Icon icon={glyph} />
            <span>
              {choiceLabel(question, answer, id, on ? other : undefined)}
              {on && <VisuallyHidden> (picked)</VisuallyHidden>}
            </span>
          </li>
        );
      })}
    </Options>
  );
}

function Ranking({ question, answer, ranked, other }: { question: Question; answer: Answer; ranked: string[]; other?: string }) {
  const rows = [...ranked.map((id) => choiceLabel(question, answer, id)), ...(other ? [`Other: ${other}`] : [])];
  const taken = new Set(ranked);
  const rest = question.choices.filter((c) => !taken.has(c.id));
  return (
    <>
      <RankItems>
        {rows.map((text, i) => (
          <li key={`${i}-${text}`}>
            <RankChip data-top={i === 0 ? "" : undefined} aria-hidden="true">
              {i + 1}
            </RankChip>
            <span>{text}</span>
          </li>
        ))}
      </RankItems>
      {rest.length > 0 && (
        <Unranked>
          <UnrankedLabel>Not ranked</UnrankedLabel>
          <UnrankedList>
            {rest.map((c) => (
              <li key={c.id}>{choiceLabel(question, answer, c.id)}</li>
            ))}
          </UnrankedList>
        </Unranked>
      )}
    </>
  );
}

function AnswerBody({ question, answer }: { question: Question; answer: Answer }) {
  const value = answer.value;
  if (!value || isEmpty(answer)) return SKIPPED;

  switch (value.kind) {
    case "text":
      return <OwnWords>{value.text}</OwnWords>;
    case "choice":
      return <ChoiceOptions question={question} answer={answer} picked={value.choice ? [value.choice] : []} other={value.other} multi={false} />;
    case "choices":
      return <ChoiceOptions question={question} answer={answer} picked={value.choices} other={value.other} multi />;
    case "rank":
      return <Ranking question={question} answer={answer} ranked={value.ranked} other={value.other} />;
  }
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
          const answer = byQuestion.get(question.id);
          return (
            <li key={question.id}>
              <QuestionNumber aria-hidden="true">{i + 1}</QuestionNumber>
              <Body>
                <Prompt>
                  <VisuallyHidden>Question {i + 1}: </VisuallyHidden>
                  {question.prompt}
                </Prompt>
                {answer ? (
                  <AnswerBody question={question} answer={answer} />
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
