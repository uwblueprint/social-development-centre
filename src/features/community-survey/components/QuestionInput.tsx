"use client";

import { styled } from "next-yak";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { RadioCard, RadioCardGroup } from "@/components/ui/RadioGroup";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { CheckCardGroup } from "@/features/intake/components/CheckCardGroup";
import { OtherChoice } from "@/features/intake/components/OtherChoice";
import { TopicRanking } from "@/features/intake/components/TopicRanking";
import { OTHER_CHOICE_ID as OTHER } from "../model";
import { emptyAnswers } from "@/features/intake/types";
import type { AnswerValue, Question } from "../model";
import { surveyCopy } from "./surveyCopy";

/*
 * One question's control, from the intake letter's own parts: cards for choices, drag-to-rank for rankings,
 * the kit's text fields for words. The draft is what's on screen; `toValue` turns it into what gets saved.
 */

export type Draft =
  | { kind: "text"; text: string }
  | { kind: "choice"; choice: string | null; other: string }
  | { kind: "choices"; choices: string[]; other: string }
  /** `ranked` stays null until they move something, so an untouched ranking can be skipped. */
  | { kind: "rank"; ranked: string[] | null; other: string };

export function toDraft(question: Question, value: AnswerValue | null | undefined): Draft {
  switch (question.type) {
    case "short_text":
    case "long_text":
      return { kind: "text", text: value?.kind === "text" ? value.text : "" };
    case "single_choice":
      return value?.kind === "choice" ? { kind: "choice", choice: value.choice, other: value.other ?? "" } : { kind: "choice", choice: null, other: "" };
    case "multi_choice":
      return value?.kind === "choices" ? { kind: "choices", choices: value.choices, other: value.other ?? "" } : { kind: "choices", choices: [], other: "" };
    case "ranking":
      return value?.kind === "rank" ? { kind: "rank", ranked: value.ranked.filter((id) => id !== OTHER), other: value.other ?? "" } : { kind: "rank", ranked: null, other: "" };
  }
}

/** Null when nothing was answered: a skip (or, for a required question, not yet done). */
export function toValue(draft: Draft): AnswerValue | null {
  switch (draft.kind) {
    case "text":
      return draft.text.trim() ? { kind: "text", text: draft.text.trim() } : null;
    case "choice":
      if (!draft.choice) return null;
      return draft.choice === OTHER && draft.other.trim() ? { kind: "choice", choice: draft.choice, other: draft.other.trim() } : { kind: "choice", choice: draft.choice };
    case "choices": {
      if (draft.choices.length === 0) return null;
      const other = draft.choices.includes(OTHER) ? draft.other.trim() : "";
      return other ? { kind: "choices", choices: draft.choices, other } : { kind: "choices", choices: draft.choices };
    }
    case "rank": {
      if (!draft.ranked?.length) return null;
      const other = draft.other.trim();
      // The typed topic is ranked last: the database only takes Other text with Other in the ranking.
      return other ? { kind: "rank", ranked: [...draft.ranked.filter((id) => id !== OTHER), OTHER], other } : { kind: "rank", ranked: draft.ranked };
    }
  }
}

/** "Other" is chosen with nothing typed beside it: the database refuses that answer, so the page asks first. */
export function otherIsBlank(draft: Draft): boolean {
  if (draft.kind === "choice") return draft.choice === OTHER && !draft.other.trim();
  if (draft.kind === "choices") return draft.choices.includes(OTHER) && !draft.other.trim();
  return false;
}

/* One column, as in the letter design: each choice on its own line. */
const Choices = styled(RadioCardGroup)`
  grid-template-columns: 1fr;
  gap: var(--space-3);
`;

const CardText = styled.span`
  /* Leave room for the card's check in the corner. */
  padding-right: var(--space-6);
  font-size: var(--text-md);
  line-height: var(--leading-ui);
`;

/** More choices than this, and no "Other", read better as a dropdown. */
const CARDS_MAX = 6;

export function QuestionInput({
  question,
  draft,
  onChange,
  headingId,
  error,
}: {
  question: Question;
  draft: Draft;
  onChange: (next: Draft) => void;
  /** The question's heading, which names the control. */
  headingId: string;
  error?: string;
}) {
  const otherLabel = question.allowOther ? surveyCopy.otherText : undefined;

  if (draft.kind === "text") {
    const long = question.type === "long_text";
    return (
      <Field label={surveyCopy.answerLabel} required={question.required} error={error}>
        {(props) =>
          long ? (
            <Textarea {...props} rows={5} maxLength={2000} value={draft.text} onChange={(e) => onChange({ kind: "text", text: e.target.value })} />
          ) : (
            <Input {...props} maxLength={200} autoComplete="off" value={draft.text} onChange={(e) => onChange({ kind: "text", text: e.target.value })} />
          )
        }
      </Field>
    );
  }

  if (draft.kind === "choice") {
    if (question.choices.length > CARDS_MAX && !question.allowOther) {
      return (
        <Select
          aria-labelledby={headingId}
          options={question.choices.map((c) => ({ value: c.id, label: c.label }))}
          value={draft.choice ?? ""}
          placeholder={surveyCopy.chooseOne}
          onValueChange={(choice) => onChange({ ...draft, choice })}
        />
      );
    }
    return (
      <Choices name={question.id} aria-labelledby={headingId} value={draft.choice ?? ""} onValueChange={(choice) => onChange({ ...draft, choice })}>
        {question.choices.map((c) => (
          <RadioCard key={c.id} value={c.id}>
            <CardText>{c.label}</CardText>
          </RadioCard>
        ))}
        {otherLabel && (
          <OtherChoice
            kind="radio"
            name={question.id}
            checked={draft.choice === OTHER}
            text={draft.other}
            onTextChange={(other) => onChange({ ...draft, other })}
            textLabel={otherLabel}
          />
        )}
      </Choices>
    );
  }

  if (draft.kind === "choices") {
    return (
      <CheckCardGroup
        name={question.id}
        labelledBy={headingId}
        options={question.choices}
        value={draft.choices}
        onChange={(choices) => onChange({ ...draft, choices })}
        otherValue={draft.other}
        onOtherChange={(other) => onChange({ ...draft, other })}
        otherLabel={otherLabel}
      />
    );
  }

  const ranks = Object.fromEntries((draft.ranked ?? []).map((id, i) => [id, i + 1]));
  return (
    <TopicRanking
      choices={question.choices}
      answers={{ ...emptyAnswers, topicRanks: ranks, topicsOther: draft.other }}
      hint={surveyCopy.rankHint}
      otherLabel={otherLabel}
      onOrderChange={(ranked) => onChange({ ...draft, ranked })}
      onOtherChange={(other) => onChange({ ...draft, other })}
    />
  );
}
