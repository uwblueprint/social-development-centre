"use client";

import * as React from "react";
import { styled } from "next-yak";
import { Circle, Square, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ErrorIcon } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/Input";
import { MOVE_SHORTCUTS, SortableList } from "@/components/ui/SortableList";
import type { Choice, QuestionType } from "@/features/community-survey/model";
import { MAX_CHOICES, choiceDomId, newChoice } from "./editorState";

/* Icon-only, a control's height square. Its glyph sits --space-3 in from the box, so a row that ends in one pulls it
   out by that much and the glyph (the X, the footer's icons) ends on the card's right edge. */
export const EdgeButton = styled(Button)`
  &&& {
    flex-shrink: 0;
    width: var(--control-height);
    padding: 0;
  }
`;

const Wrap = styled.div``;

/* What goes wrong with a question, under the part it's about, on the text column. */
export const Problem = styled.span`
  display: flex;
  align-items: flex-start;
  gap: var(--space-2);
  font-size: var(--text-xs);
  line-height: var(--leading-ui);
  color: var(--color-danger);
`;

/* The same box and gap as an option's glyph, so the message starts on the options' text column. */
export const ProblemIcon = styled.span`
  display: inline-flex;
  align-items: center;
  flex: none;
  width: var(--space-4);
  height: 1lh;
`;

/* An option: its glyph on the card's left line (the question field's border), then its text, then the X.
   Glyph and gap are fixed, so every option's text, "Other…" and "Add option" start on one column. */
const Row = styled.div`
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-width: 0;

  & > button:last-child {
    margin-right: calc(var(--space-3) * -1);
  }
`;

/* What a person will see: a ring for multiple choice, a box for checkboxes, the place for ranking. Not interactive. */
const Glyph = styled.span`
  display: inline-flex;
  align-items: center;
  flex: none;
  width: var(--space-4);
  font-size: var(--text-sm);
  line-height: var(--leading-ui);
  font-variant-numeric: tabular-nums;
  color: var(--color-text-muted);
`;

const Grow = styled.div`
  flex: 1;
  min-width: 0;
`;

const OtherText = styled.span`
  flex: 1;
  min-width: 0;
  font-size: var(--text-sm);
  line-height: var(--control-height);
  color: var(--color-text-muted);
`;

/*
 * Plain rows (the table variant, which drops the position numbers): no box, no dividers, no hover fill.
 * The drag handle hangs left of the glyph, in the card's padding (its glyph --space-3 + --space-2 out from the line),
 * so it takes no width. With a mouse it shows on
 * hover or focus, as does the X; on touch both always show.
 */
const ListBox = styled.div`
  &&& > ul > li {
    min-height: 0;
    padding: 0;
    gap: 0;
    background: transparent;
    box-shadow: none;
  }
  &&& > ul > li::after {
    content: none;
  }
  &&& > ul > li[data-dragging="true"] {
    background: var(--color-surface-raised);
    box-shadow: var(--shadow-md);
  }
  &&& > ul > li > button:first-child {
    position: absolute;
    top: 50%;
    right: calc(100% - var(--space-2));
    transform: translateY(-50%);
  }
  &&& > ul > li > button:first-child:hover {
    background: transparent;
  }

  @media (hover: hover) {
    &&& > ul > li > button:first-child,
    &&& > ul > li > div > div > button:last-child {
      opacity: 0;
    }
    &&& > ul > li:is(:hover, :focus-within, [data-dragging="true"]) > button:first-child,
    &&& > ul > li:is(:hover, :focus-within) > div > div > button:last-child {
      opacity: 1;
    }
  }
`;

/* "Other…" shows its X the same way as an option. */
const OtherRow = styled(Row)`
  @media (hover: hover) {
    &:not(:hover, :focus-within) > button:last-child {
      opacity: 0;
    }
  }
`;

const AddRow = styled(Row)`
  flex-wrap: wrap;
  column-gap: var(--space-2);
  row-gap: 0;
  font-size: var(--text-sm);
  line-height: var(--leading-ui);
  color: var(--color-text-muted);
`;

/* Reads like the next, empty option: muted text, a bottom line on hover. */
const AddOption = styled(Button)`
  &&& {
    height: var(--control-height);
    padding: 0;
    border-radius: 0;
    border-width: 0 0 1px;
    border-color: transparent;
    font-weight: var(--weight-regular);
    color: var(--color-text-muted);
  }
  &&&:hover {
    background: transparent;
    border-bottom-color: var(--color-border-strong);
  }
`;

const AddOther = styled(Button)`
  &&& {
    height: var(--control-height);
    padding: 0;
    border-width: 0;
    font-weight: var(--weight-medium);
    color: var(--color-primary);
  }
  &&&:hover {
    background: transparent;
    text-decoration: underline;
  }
`;

/** `index` null: a ranking row with no place of its own (Add option). */
function TypeGlyph({ type, index }: { type: QuestionType; index: number | null }) {
  return (
    <Glyph aria-hidden="true">
      {type === "ranking" ? (index === null ? null : `${index + 1}.`) : <Icon icon={type === "multi_choice" ? Square : Circle} />}
    </Glyph>
  );
}

interface ChoiceListProps {
  questionId: string;
  type: QuestionType;
  choices: Choice[];
  allowOther: boolean;
  /** The id of the first control, so errors can focus it. */
  fieldId: string;
  invalid: boolean;
  describedBy?: string;
  onChange: (choices: Choice[]) => void;
  onAllowOther: (allowOther: boolean) => void;
  /** Called with the option that was taken out and where it was, so the page can offer Undo. */
  onRemove: (choice: Choice, index: number) => void;
  focusChoice: (domId: string) => void;
}

/** Options as rows: edit the text in place, drag or Alt+Up/Down to reorder, remove with the X. Up to 8. */
export function ChoiceList({ questionId, type, choices, allowOther, fieldId, invalid, describedBy, onChange, onAllowOther, onRemove, focusChoice }: ChoiceListProps) {
  const full = choices.length >= MAX_CHOICES;
  // Nothing says there's a limit until they try to go past it; then it shows under the options until the next edit.
  const [tooMany, setTooMany] = React.useState(false);
  const change = (next: Choice[], overflowed = false) => {
    setTooMany(overflowed);
    onChange(next);
  };
  const relabel = (id: string, label: string) => change(choices.map((c) => (c.id === id ? { ...c, label } : c)));

  const addAfter = (index: number) => {
    if (full) return setTooMany(true);
    const added = newChoice();
    const next = [...choices];
    next.splice(index + 1, 0, added);
    change(next);
    focusChoice(domId(next, index + 1));
  };

  /* The first option carries the list's id (fieldId); with none left, Add option does. */
  const domId = (list: Choice[], index: number) => (index <= 0 || !list[index] ? fieldId : choiceDomId(questionId, list, index));

  // Backspace in an empty option takes it out and moves up a line, as in Google Forms. Nothing was typed, so no Undo.
  const removeEmpty = (index: number) => {
    const next = choices.filter((_, i) => i !== index);
    change(next);
    focusChoice(domId(next, index - 1));
  };

  // A pasted list becomes one option per line, as many as there's room for.
  const paste = (index: number, event: React.ClipboardEvent<HTMLInputElement>) => {
    const lines = event.clipboardData
      .getData("text")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) return;
    event.preventDefault();
    const [first, ...rest] = lines;
    const next = choices.map((c, i) => (i === index ? { ...c, label: first } : c));
    const room = MAX_CHOICES - choices.length;
    next.splice(index + 1, 0, ...rest.slice(0, room).map((l) => newChoice(l)));
    change(next, rest.length > room);
  };

  const addFirst = choices.length === 0;
  // The empty ones are what's wrong when there are any; otherwise the first option carries the list's error.
  const anyEmpty = choices.some((c) => !c.label.trim());

  return (
    <Wrap
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setTooMany(false);
      }}
    >
      {choices.length > 0 && (
        <ListBox>
          <SortableList
            variant="table"
            items={choices}
            getId={(c) => c.id}
            getLabel={(c) => c.label.trim() || "New option"}
            onReorder={(next) => change(next)}
            aria-label="Options"
            handleTabbable={false}
          >
            {(choice, row) => {
              const index = choices.findIndex((c) => c.id === choice.id);
              const name = choice.label.trim() || `option ${index + 1}`;
              return (
                <Row>
                  <TypeGlyph type={type} index={index} />
                  <Grow>
                    <Input
                      appearance="quiet"
                      id={domId(choices, index)}
                      aria-label={`Option ${index + 1}`}
                      maxLength={300}
                      aria-invalid={invalid && (!choice.label.trim() || (index === 0 && !anyEmpty)) ? true : undefined}
                      aria-describedby={index === 0 ? describedBy : undefined}
                      autoComplete="off"
                      value={choice.label}
                      onChange={(event) => relabel(choice.id, event.target.value)}
                      onPaste={(event) => paste(index, event)}
                      aria-keyshortcuts={MOVE_SHORTCUTS}
                      onKeyDown={(event) => {
                        row.moveKeyDown(event);
                        if (event.defaultPrevented) return;
                        if (event.key === "Enter") {
                          event.preventDefault();
                          if (choice.label.trim()) addAfter(index);
                        } else if (event.key === "Backspace" && choice.label === "" && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
                          event.preventDefault();
                          removeEmpty(index);
                        }
                      }}
                    />
                  </Grow>
                  <EdgeButton type="button" $variant="ghost" aria-label={`Remove ${name}`} onClick={() => onRemove(choice, index)}>
                    <Icon icon={X} />
                  </EdgeButton>
                </Row>
              );
            }}
          </SortableList>
        </ListBox>
      )}
      {allowOther && (
        <OtherRow>
          <TypeGlyph type={type} index={choices.length} />
          <OtherText>Other…</OtherText>
          <EdgeButton type="button" $variant="ghost" aria-label="Remove “Other”" onClick={() => onAllowOther(false)}>
            <Icon icon={X} />
          </EdgeButton>
        </OtherRow>
      )}
      <AddRow>
        {/* A ranking's Add option has no number: it would repeat Other's. The empty column keeps the text in line. */}
        <TypeGlyph type={type} index={null} />
        <AddOption
          type="button"
          $variant="ghost"
          id={addFirst ? fieldId : undefined}
          // Named outright: with no options it carries the list's id, so nothing else may rename it.
          aria-label="Add option"
          aria-describedby={addFirst ? describedBy : undefined}
          onClick={() => addAfter(choices.length - 1)}
        >
          Add option
        </AddOption>
        {!allowOther && (
          <>
            <span>or</span>
            <AddOther type="button" $variant="ghost" onClick={() => onAllowOther(true)}>
              add “Other”
            </AddOther>
          </>
        )}
      </AddRow>
      {tooMany && (
        <Problem role="alert">
          <ProblemIcon>
            <ErrorIcon />
          </ProblemIcon>
          Questions can have up to {MAX_CHOICES} options
        </Problem>
      )}
    </Wrap>
  );
}
