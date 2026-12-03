"use client";

import { styled } from "next-yak";
import { Card } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { Textarea } from "@/components/ui/Textarea";
import { MAX_INTRO } from "@/features/community-survey/model";

/* The same card as a question (QuestionEditor), so the letter reads as the first thing in the survey. */
const IntroCard = styled(Card)`
  --card-pad: var(--space-5);

  &&& {
    border: 0;
    box-shadow: inset 0 0 0 1px var(--color-border);
  }
  min-width: 0;
  padding: var(--card-pad);

  &&&:focus-within {
    box-shadow:
      inset var(--space-1) 0 0 var(--color-primary),
      inset 0 0 0 1px var(--color-border);
  }

  @media (max-width: 767px) {
    --card-pad: var(--space-4);
  }
`;

export const INTRO_ID = "survey-intro";

/** The welcome letter, above the questions. It publishes with them. */
export function IntroEditor({
  value,
  error,
  onChange,
  onBlur,
}: {
  value: string;
  /** Shown after a blur or a publish attempt. */
  error?: string;
  onChange: (value: string) => void;
  onBlur: () => void;
}) {
  return (
    <IntroCard>
      <Field id={INTRO_ID} label="Welcome letter" hint="People read this after opening the envelope, before the first question." error={error}>
        {(props) => <Textarea {...props} rows={3} maxLength={MAX_INTRO} value={value} onChange={(event) => onChange(event.target.value)} onBlur={onBlur} />}
      </Field>
    </IntroCard>
  );
}
