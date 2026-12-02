"use client";

import type * as React from "react";
import { styled } from "next-yak";
import { Copy, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { ErrorIcon } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { MOVE_SHORTCUTS } from "@/components/ui/SortableList";
import { Tooltip } from "@/components/ui/Tooltip";
import { isChoiceType, type Choice, type Question, type QuestionType } from "@/features/community-survey/model";
import { ChoiceList, EdgeButton, Problem, ProblemIcon } from "./ChoiceList";
import { TYPE_OPTIONS, choicesId, promptId, typeId, type Issue } from "./editorState";

/*
 * One question as a card, always editable. Everything inside starts on one line, the card's left padding: the question
 * field's border, the option glyphs, the answer line, the errors. Everything ends on the right padding: the type
 * select's border, the X glyphs, the footer's glyphs.
 * The card being edited gets a bar on its left edge, like a cursor in the margin.
 */
const QuestionCard = styled(Card)`
  --card-pad: var(--space-5);

  &&& {
    border: 0;
    box-shadow: inset 0 0 0 1px var(--color-border);
  }
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  min-width: 0;
  padding: var(--card-pad) var(--card-pad) 0;

  &&&:focus-within {
    box-shadow:
      inset var(--space-1) 0 0 var(--color-primary),
      inset 0 0 0 1px var(--color-border);
  }

  @media (max-width: 767px) {
    --card-pad: var(--space-4);
  }
`;

/* The question takes the room; the type sits to its right, one width for every card. Narrow: the type drops under it. */
const Top = styled.div`
  display: flex;
  align-items: flex-start;
  gap: var(--space-3);

  & > :first-child {
    flex: 1;
    min-width: 0;
  }
  & > :last-child {
    flex: none;
    width: calc(var(--space-8) * 4 - var(--space-4));
  }

  @media (max-width: 767px) {
    flex-direction: column;
    align-items: stretch;

    & > :last-child {
      width: 100%;
    }
  }
`;

const Stack = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
`;

/* Where a text answer will go: a quiet line, like the empty answer people will see. */
const AnswerLine = styled.div`
  max-width: 50%;
  padding: var(--space-2) 0;
  border-bottom: 1px dotted var(--color-border-strong);
  font-size: var(--text-sm);
  line-height: var(--leading-ui);
  color: var(--color-text-muted);

  @media (max-width: 767px) {
    max-width: none;
  }
`;

/* A hairline, then the card's two actions on the right, the last glyph on the right edge. */
const Footer = styled.div`
  display: flex;
  justify-content: flex-end;
  gap: var(--space-1);
  padding: var(--space-2) 0;
  border-top: 1px solid var(--color-border);

  & > button:last-child {
    margin-right: calc(var(--space-3) * -1);
  }
`;

interface QuestionEditorProps {
  question: Question;
  /** Errors to show now: after a blur or a publish attempt. */
  issues: Issue[];
  onChange: (question: Question) => void;
  onChangeType: (type: QuestionType) => void;
  onRemoveChoice: (choice: Choice, index: number) => void;
  onTouch: (field: Issue["field"]) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  focusAfter: (domId: string) => void;
  /** Alt+Up and Alt+Down in the question field move the card (SortableList's row.moveKeyDown). */
  onMoveKeyDown: (event: React.KeyboardEvent) => void;
}

/** One question, always open: what it asks, its type and its options. Every edit applies at once to the local copy. */
export function QuestionEditor({ question, issues, onChange, onChangeType, onRemoveChoice, onTouch, onDuplicate, onDelete, focusAfter, onMoveKeyDown }: QuestionEditorProps) {
  const promptError = issues.find((i) => i.field === "prompt")?.message;
  const choicesError = issues.find((i) => i.field === "choices")?.message;
  const promptErrorId = `${promptId(question.id)}-error`;
  const choicesErrorId = `${choicesId(question.id)}-error`;

  return (
    <QuestionCard>
      <Stack>
        <Top>
          <Input
            id={promptId(question.id)}
            aria-label="Question"
            placeholder="Question"
            maxLength={500}
            aria-invalid={promptError ? true : undefined}
            aria-describedby={promptError ? promptErrorId : undefined}
            autoComplete="off"
            value={question.prompt}
            onChange={(event) => onChange({ ...question, prompt: event.target.value })}
            onBlur={() => onTouch("prompt")}
            aria-keyshortcuts={MOVE_SHORTCUTS}
            onKeyDown={onMoveKeyDown}
          />
          <div>
            <Select id={typeId(question.id)} aria-label="Type" options={TYPE_OPTIONS} value={question.type} onValueChange={(v) => onChangeType(v as QuestionType)} />
          </div>
        </Top>
        {promptError && (
          <Problem id={promptErrorId}>
            <ProblemIcon>
              <ErrorIcon />
            </ProblemIcon>
            {promptError}
          </Problem>
        )}
      </Stack>

      {isChoiceType(question.type) ? (
        // Leaving the whole list, not one option, is when "Add at least 2 options" becomes fair to say.
        <Stack
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) onTouch("choices");
          }}
        >
          <ChoiceList
            questionId={question.id}
            type={question.type}
            choices={question.choices}
            allowOther={question.allowOther}
            fieldId={choicesId(question.id)}
            invalid={!!choicesError}
            describedBy={choicesError ? choicesErrorId : undefined}
            onChange={(choices) => onChange({ ...question, choices })}
            onAllowOther={(allowOther) => onChange({ ...question, allowOther })}
            onRemove={onRemoveChoice}
            focusChoice={focusAfter}
          />
          {choicesError && (
            <Problem id={choicesErrorId}>
              <ProblemIcon>
                <ErrorIcon />
              </ProblemIcon>
              {choicesError}
            </Problem>
          )}
        </Stack>
      ) : (
        <AnswerLine aria-hidden="true">{question.type === "long_text" ? "Long answer text" : "Short answer text"}</AnswerLine>
      )}

      <Footer>
        <Tooltip content="Duplicate question" pinOnClick={false}>
          <EdgeButton type="button" $variant="ghost" aria-label="Duplicate question" onClick={onDuplicate}>
            <Icon icon={Copy} />
          </EdgeButton>
        </Tooltip>
        <Tooltip content="Delete question" pinOnClick={false}>
          <EdgeButton type="button" $variant="ghost" aria-label="Delete question" onClick={onDelete}>
            <Icon icon={Trash2} />
          </EdgeButton>
        </Tooltip>
      </Footer>
    </QuestionCard>
  );
}
