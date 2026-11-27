"use client";

import * as React from "react";
import { styled } from "next-yak";
import { CircleAlert } from "lucide-react";
import { DropdownMenuShortcut } from "@/components/ui/DropdownMenu";
import { Icon } from "@/components/ui/Icon";
import { SearchField } from "@/components/ui/SearchField";
import { applyQuick, completeQuick, hasOperators, type QuickField, type QuickResult, type Vocabulary } from "./quickFilters";

/*
 * The People search box with quick filters. Same look and behaviour as the referral page's email field
 * (src/features/referrals/ReferPage.tsx): the rest of a word shows faintly after the cursor with a Tab key
 * beside it; Tab or the right arrow accepts, clicking the key accepts, anything else carries on typing.
 * Enter turns operators such as `membership:cancelled` into filters (see quickFilters.ts).
 * The ghost pattern is copied here, not shared, so the referral page is untouched; it could move into the kit.
 */

export const quickCopy = {
  placeholder: "Search people or tags",
  completeKey: "Tab",
  /** Read out when an ending is on offer. */
  announce: (ending: string) => `Press Tab to complete: ${ending}`,
};

const Box = styled.div`
  position: relative;
  min-width: 0;
`;

/* Same box as the input's text (its border and padding), so the ending sits where the typed text ends. */
const Ghost = styled.span`
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: var(--control-height);
  display: flex;
  align-items: center;
  gap: var(--space-2);
  /* The kit search field's own padding: icon column on the left, room for its clear button on the right. */
  padding: 0 calc(var(--space-6) + var(--space-2)) 0 calc(var(--space-3) + var(--space-5));
  border: 1px solid transparent;
  overflow: hidden;
  pointer-events: none;
  font-size: var(--text-sm);
  line-height: var(--leading-none);
  white-space: pre;
`;

const Text = styled.span`
  min-width: 0;
  overflow: hidden;
`;

const Typed = styled.span`
  color: transparent;
`;

const Ending = styled.span`
  color: var(--color-text-muted);
`;

const KeyHint = styled(DropdownMenuShortcut)`
  margin-left: 0;
  flex-shrink: 0;
  padding: var(--space-1);
  font-family: inherit;
  letter-spacing: var(--tracking-tight);
  background: transparent;
  border-color: var(--color-border);
  /* Clicking or tapping it completes too (the pointer path for Tab; phones have no Tab key). */
  pointer-events: auto;
  cursor: pointer;
`;

/* Under the field, over the page, so the layout never jumps. */
const Message = styled.div`
  position: absolute;
  top: 100%;
  left: 0;
  right: 0;
  margin-top: var(--space-1);
  z-index: var(--z-raised);
  pointer-events: none;
`;

const Problem = styled.span`
  display: inline-flex;
  align-items: flex-start;
  gap: var(--space-2);
  max-width: 100%;
  padding: var(--space-1) var(--space-2);
  border: 1px solid var(--color-danger-border);
  border-radius: var(--radius-sm);
  background: var(--color-danger-subtle);
  color: var(--color-danger);
  font-size: var(--text-xs);
  overflow-wrap: anywhere;

  svg {
    flex-shrink: 0;
    height: 1lh;
  }
`;

const Hidden = styled.span`
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
`;

export function QuickSearch({
  value,
  onValueChange,
  onQuickFilters,
  onOpenFilter,
  vocab,
  pending,
  ...field
}: {
  value: string;
  onValueChange: (value: string) => void;
  /** Enter with operators in the text: the filters to set. The text is already cut down to what is left. */
  onQuickFilters: (result: QuickResult) => void;
  /** Tab on a filter's name ("tag"): open that filter. */
  onOpenFilter?: (field: QuickField) => void;
  vocab: Vocabulary;
  pending?: boolean;
  "aria-label": string;
  placeholder?: string;
}) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [focused, setFocused] = React.useState(false);
  const [atEnd, setAtEnd] = React.useState(true);
  const [fits, setFits] = React.useState(true);
  const [problem, setProblem] = React.useState("");
  const hintId = React.useId();

  const completion = React.useMemo(() => completeQuick(value, vocab), [value, vocab]);
  // Tab completes whenever there's a completion at the caret. The faint ending is only drawn while the text fits:
  // once it scrolls inside the box they'd no longer line up, but Tab must still complete (PM test, 24 Nov: on a
  // narrow box Tab otherwise moved focus to the clear button and Enter wiped the text).
  const ready = focused && atEnd && completion !== null;
  const showing = ready && fits;

  // The ending is drawn at the end of the typed text; once the text scrolls inside the box they no longer line up.
  React.useLayoutEffect(() => {
    const el = inputRef.current;
    if (el) setFits(el.scrollWidth <= el.clientWidth);
  }, [value, completion]);

  const sync = (el: HTMLInputElement) => setAtEnd(el.selectionStart === el.value.length && el.selectionEnd === el.value.length);

  function accept() {
    if (!completion) return;
    onValueChange(completion.next);
    setProblem("");
    // A filter's name opens that filter's own picker: the popover shows the choices, typing `tag:` wouldn't.
    if (completion.openFilter) onOpenFilter?.(completion.openFilter);
  }

  return (
    <Box>
      <SearchField
        {...field}
        ref={inputRef}
        value={value}
        pending={pending}
        autoComplete="off"
        spellCheck={false}
        aria-describedby={ready ? hintId : undefined}
        onChange={(e) => {
          onValueChange(e.target.value);
          setProblem("");
          sync(e.target);
        }}
        /* Typing already updates the text; a late debounced search must not undo what Enter just did. */
        onSearch={() => {}}
        onFocus={(e) => {
          setFocused(true);
          sync(e.currentTarget);
        }}
        onBlur={() => setFocused(false)}
        onSelect={(e) => sync(e.currentTarget)}
        onKeyUp={(e) => sync(e.currentTarget)}
        onClick={(e) => sync(e.currentTarget)}
        onKeyDown={(e) => {
          if (ready && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === "Tab" || e.key === "ArrowRight")) {
            e.preventDefault();
            accept();
            return;
          }
          if (e.key === "Enter" && hasOperators(value)) {
            e.preventDefault();
            const result = applyQuick(value, vocab);
            setProblem(result.problem);
            onValueChange(result.rest);
            onQuickFilters(result);
          }
        }}
      />
      {ready && completion && (
        <>
          {showing && <Ghost aria-hidden="true">
            <Text>
              <Typed>{value}</Typed>
              <Ending>{completion.ending}</Ending>
            </Text>
            <KeyHint
              onMouseDown={(e) => {
                // Keep focus in the field: a blur would hide the ending before the click lands.
                e.preventDefault();
                accept();
              }}
            >
              {quickCopy.completeKey}
            </KeyHint>
          </Ghost>}
          <Hidden id={hintId}>{quickCopy.announce(completion.ending)}</Hidden>
        </>
      )}
      <Message role="status" aria-live="polite">
        {problem && (
          <Problem>
            <Icon icon={CircleAlert} size={14} />
            <span>{problem}</span>
          </Problem>
        )}
      </Message>
    </Box>
  );
}
