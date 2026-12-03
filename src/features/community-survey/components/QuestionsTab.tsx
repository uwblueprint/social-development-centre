"use client";

import * as React from "react";
import { styled } from "next-yak";
import { CircleAlert, ListChecks, Plus, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/DropdownMenu";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { SortableList } from "@/components/ui/SortableList";
import { useToast } from "@/components/ui/Toast";
import { DEFAULT_INTRO, type ActionResult, type Choice, type EditorActions, type EditorData, type Question, type QuestionType, type SurveyVersion } from "@/features/community-survey/model";
import { PublishDialog } from "./ConfirmDialogs";
import { INTRO_ID, IntroEditor } from "./IntroEditor";
import { PUBLISH_BUTTON_ID, PUBLISH_STATUS_ID, PublishBar } from "./PublishBar";
import { QuestionEditor } from "./QuestionEditor";
import {
  TYPE_OPTIONS,
  changeType,
  choiceDomId,
  choicesId,
  duplicateQuestion,
  issueKey,
  newQuestion,
  promptId,
  publishImpact,
  quoted,
  sameQuestions,
  toPublish,
  typeId,
  validate,
  type Issue,
} from "./editorState";

const ADD_ID = "add-question";
const RETRY_ID = "publish-retry";

const Wrap = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  width: 100%;
  max-width: var(--flow-width);
`;

/*
 * Every question is a card, one under another. The list's own row padding, dividers and position numbers go.
 * The drag handle sits in the middle of the card's top padding, turned to lie flat (six dots across). It takes no
 * room: where it overlaps the question field, the field (painted later) gets the click. With a mouse it shows on
 * hover or focus; on touch it always shows.
 */
const Rows = styled.div`
  &&& > ul {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
  &&& > ul > li {
    display: block;
    padding: 0;
    border-bottom: 0;
    background: transparent;
    border-radius: var(--radius-lg);
  }
  &&& > ul > li > span[aria-hidden="true"] {
    display: none;
  }
  &&& > ul > li > button:first-child {
    position: absolute;
    top: calc(var(--space-5) / 2 - var(--control-height) / 2);
    left: 50%;
    transform: translateX(-50%) rotate(90deg);
  }
  &&& > ul > li > button:first-child:hover {
    background: transparent;
  }

  @media (max-width: 767px) {
    &&& > ul > li > button:first-child {
      top: calc(var(--space-4) / 2 - var(--control-height) / 2);
    }
  }
  @media (hover: hover) {
    &&& > ul > li > button:first-child {
      opacity: 0;
    }
    &&& > ul > li:is(:hover, :focus-within, [data-dragging="true"]) > button:first-child {
      opacity: 1;
    }
  }
`;

const Alert = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--text-sm);
  line-height: var(--leading-ui);
  color: var(--color-danger);

  & > svg {
    flex-shrink: 0;
  }
`;

const AddRow = styled.div`
  display: flex;
`;

const Locked = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
`;

/** A write that throws counts as a failed one. */
async function attempt<T>(run: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    return await run();
  } catch {
    return { status: "error", message: "" };
  }
}

function AddQuestionMenu({ onAdd }: { onAdd: (type: QuestionType) => string }) {
  // The new question's field, where the cursor goes once the menu has closed (instead of back to Add question).
  const added = React.useRef<string | null>(null);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button id={ADD_ID} type="button" $variant="outline">
          <Icon icon={Plus} />
          Add question
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        onCloseAutoFocus={(event) => {
          const id = added.current;
          added.current = null;
          const active = document.activeElement;
          if (id) {
            event.preventDefault();
            document.getElementById(id)?.focus();
          } else if (active instanceof HTMLElement && active !== document.body && !active.closest('[role="menu"]')) {
            // The cursor already went somewhere on purpose (a menu closing late, after a quick add): leave it there.
            event.preventDefault();
          }
        }}
      >
        {TYPE_OPTIONS.map((option) => (
          <DropdownMenuItem
            key={option.value}
            onSelect={() => {
              added.current = onAdd(option.value);
            }}
          >
            <Icon icon={option.icon} />
            {option.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * The Questions tab: edit a copy of the latest published version (its welcome letter and questions), then publish it as
 * the next version.
 * Nothing is saved until Publish; closing the editor drops unpublished edits, and reopening starts from what's published.
 */
export function QuestionsTab({
  editor,
  actions,
  onChangedChange,
}: {
  editor: EditorData;
  actions: EditorActions;
  /** Told whenever the questions start or stop differing from what's published, so closing can ask first. */
  onChangedChange?: (changed: boolean) => void;
}) {
  const { toast } = useToast();
  const [published, setPublished] = React.useState<SurveyVersion | null>(editor.published);
  const [questions, setQuestions] = React.useState<Question[]>(() => structuredClone(editor.published?.questions ?? []));
  const [intro, setIntro] = React.useState(editor.published?.intro ?? DEFAULT_INTRO);
  const [introTouched, setIntroTouched] = React.useState(false);
  const [seenPublished, setSeenPublished] = React.useState(editor.published);
  if (editor.published !== seenPublished) {
    setSeenPublished(editor.published);
    setPublished(editor.published);
  }

  const [touched, setTouched] = React.useState<ReadonlySet<string>>(new Set());
  const [attempted, setAttempted] = React.useState(false);
  const [confirming, setConfirming] = React.useState(false);
  const [publishing, setPublishing] = React.useState(false);
  const [publishError, setPublishError] = React.useState<{ message: string; retry: boolean } | null>(null);

  /* Focus lands after the render that makes its target exist. */
  const focusRef = React.useRef<string | null>(null);
  const focusAfter = React.useCallback((domId: string) => {
    focusRef.current = domId;
  }, []);
  React.useEffect(() => {
    if (!focusRef.current) return;
    const element = document.getElementById(focusRef.current);
    if (!element) return;
    focusRef.current = null;
    element.focus();
    // Into a line of text: the cursor goes to its end, ready to keep typing.
    if (element instanceof HTMLInputElement) element.setSelectionRange(element.value.length, element.value.length);
  });

  /* ---------- Undo for the last thing taken away ---------- */

  const undoRef = React.useRef<(() => void) | null>(null);

  function offerUndo(title: string, restore: () => void) {
    let done = false;
    const undo = () => {
      if (done) return;
      done = true;
      if (undoRef.current === undo) undoRef.current = null;
      restore();
    };
    undoRef.current = undo;
    toast({ title, actionLabel: "Undo", onAction: undo });
  }

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "z" || !(event.ctrlKey || event.metaKey) || event.shiftKey || event.defaultPrevented) return;
      const target = event.target as HTMLElement | null;
      // Inside a text box, Ctrl+Z belongs to the text; inside a confirm dialog, to nothing.
      if (target?.closest("input, textarea, select, [contenteditable='true'], [role='alertdialog']")) return;
      if (!undoRef.current) return;
      event.preventDefault();
      undoRef.current();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  /* ---------- Editing ---------- */

  const touch = (id: string, field: Issue["field"]) => setTouched((t) => new Set(t).add(issueKey({ questionId: id, field })));

  const edit = (next: Question) => setQuestions((qs) => qs.map((q) => (q.id === next.id ? next : q)));

  function retype(question: Question, type: QuestionType) {
    const next = changeType(question, type, published, questions);
    setQuestions((qs) => qs.map((q) => (q.id === question.id ? next : q)));
    // A new id remounts the question, so put the cursor back where it was.
    focusAfter(typeId(next.id));
  }

  /** Adds a question at the end and returns its field's id, so the menu can put the cursor there when it closes. */
  function add(type: QuestionType) {
    const question = newQuestion(type);
    setQuestions((qs) => [...qs, question]);
    focusAfter(promptId(question.id));
    return promptId(question.id);
  }

  function duplicate(question: Question) {
    const copy = duplicateQuestion(question);
    setQuestions((qs) => {
      const at = qs.findIndex((q) => q.id === question.id);
      return [...qs.slice(0, at + 1), copy, ...qs.slice(at + 1)];
    });
    focusAfter(promptId(copy.id));
  }

  function remove(question: Question) {
    const index = questions.findIndex((q) => q.id === question.id);
    const neighbour = questions[index + 1] ?? questions[index - 1];
    setQuestions((qs) => qs.filter((q) => q.id !== question.id));
    focusAfter(neighbour ? promptId(neighbour.id) : ADD_ID);
    offerUndo(`Deleted ${quoted(question.prompt)}`, () =>
      setQuestions((qs) => {
        if (qs.some((q) => q.id === question.id)) return qs;
        const at = Math.min(index, qs.length);
        return [...qs.slice(0, at), question, ...qs.slice(at)];
      }),
    );
  }

  function removeChoice(question: Question, choice: Choice, index: number) {
    const choices = question.choices.filter((c) => c.id !== choice.id);
    edit({ ...question, choices });
    focusAfter(choices.length ? choiceDomId(question.id, choices, Math.min(index, choices.length - 1)) : choicesId(question.id));
    offerUndo(`Removed ${quoted(choice.label || "empty option", 30)}`, () =>
      setQuestions((qs) =>
        qs.map((q) => {
          if (q.id !== question.id || q.choices.some((c) => c.id === choice.id)) return q;
          const at = Math.min(index, q.choices.length);
          return { ...q, choices: [...q.choices.slice(0, at), choice, ...q.choices.slice(at)] };
        }),
      ),
    );
  }

  /* ---------- Checking ---------- */

  const issues = React.useMemo(() => validate(questions), [questions]);
  const shown = issues.filter((i) => attempted || touched.has(issueKey(i)));
  const problems = attempted ? new Set(issues.map((i) => i.questionId)).size : 0;
  const introMissing = !intro.trim();
  const introError = introMissing && (attempted || introTouched) ? "Write the welcome letter" : undefined;
  const changed = !published || !sameQuestions(questions, published.questions) || intro.trim() !== published.intro;
  // "Changed" for closing means something would be lost: with nothing published and no questions, nothing is.
  const unsaved = published ? changed : questions.length > 0;
  const reportChanged = React.useRef(onChangedChange);
  React.useEffect(() => {
    reportChanged.current = onChangedChange;
  });
  React.useEffect(() => {
    reportChanged.current?.(unsaved);
  }, [unsaved]);

  /* ---------- Publishing ---------- */

  const impact = React.useMemo(() => publishImpact(published, toPublish(questions), editor.inProgress), [published, questions, editor.inProgress]);
  const nextVersion = (published?.number ?? 0) + 1;

  // Read at click time, so a second click in the same moment can't start a second publish.
  const publishingRef = React.useRef(false);

  function requestPublish() {
    if (publishingRef.current) return;
    // Try again goes away with its message: keep the cursor on Publish rather than losing it.
    if (document.activeElement?.id === RETRY_ID) document.getElementById(PUBLISH_BUTTON_ID)?.focus();
    setAttempted(true);
    setPublishError(null);
    if (questions.length === 0) {
      setPublishError({ message: "Add a question before publishing", retry: false });
      document.getElementById(ADD_ID)?.focus();
      return;
    }
    if (introMissing) {
      document.getElementById(INTRO_ID)?.focus();
      return;
    }
    const first = issues[0];
    if (first) {
      // Straight away: when the errors were already showing, nothing re-renders to run focusAfter.
      document.getElementById(first.field === "prompt" ? promptId(first.questionId) : choicesId(first.questionId))?.focus();
      return;
    }
    if (impact.matters) setConfirming(true);
    else void publish();
  }

  async function publish() {
    if (publishingRef.current) return;
    publishingRef.current = true;
    const snapshot = questions;
    const letter = intro.trim();
    setConfirming(false);
    setPublishing(true);
    setPublishError(null);
    // The server publishes the questions it holds, so hand it these first. If either step fails, nothing is published.
    // Text questions lose any options kept while trying types.
    const saved = await attempt(() => actions.saveDraft(toPublish(snapshot), letter));
    const result = saved.status === "error" ? saved : await attempt(actions.publish);
    publishingRef.current = false;
    setPublishing(false);
    if (result.status === "error") {
      // A refused save says copy.invalid for every refusal (over 100 questions, a prompt over 500 characters, too many
      // choices), which is untrue for most of them, so a failed save keeps the general sentence.
      const message = saved.status === "success" ? result.message : "";
      setPublishError({ message: message || "Couldn’t publish. Your changes are still here", retry: true });
      focusAfter(RETRY_ID);
      return;
    }
    const data = result.data as { versionNumber?: number } | undefined;
    const number = data?.versionNumber ?? nextVersion;
    setPublished({ id: `version-${number}`, number, publishedAt: new Date().toISOString(), intro: letter, questions: structuredClone(toPublish(snapshot)) });
    setIntro(letter);
    setAttempted(false);
    // Publish goes away with nothing left to publish: the cursor moves to the version it made.
    focusAfter(PUBLISH_STATUS_ID);
    toast({ title: `Published version ${number}`, description: "Emails sent from now get it" });
  }

  return (
    <Wrap>
      <PublishBar
        published={published}
        changed={changed}
        problems={problems}
        publishing={publishing}
        nextVersion={nextVersion}
        onPublish={requestPublish}
      />

      {publishError && (
        <Alert role="alert">
          <Icon icon={CircleAlert} size={14} />
          {publishError.message}
          {publishError.retry && (
            <Button id={RETRY_ID} type="button" $variant="outline" $size="sm" onClick={requestPublish}>
              <Icon icon={RotateCw} size={16} />
              Try again
            </Button>
          )}
        </Alert>
      )}

      {/* While publishing, the questions hold still: what's being published is what's on screen. */}
      <Locked inert={publishing} aria-busy={publishing || undefined}>
        <IntroEditor value={intro} error={introError} onChange={setIntro} onBlur={() => setIntroTouched(true)} />
        {questions.length === 0 ? (
          <EmptyState icon={ListChecks} title="No questions yet" action={<AddQuestionMenu onAdd={add} />} />
        ) : (
          <>
            <Rows>
              <SortableList
                items={questions}
                getId={(q) => q.id}
                getLabel={(q) => q.prompt.trim() || "Untitled question"}
                onReorder={setQuestions}
                aria-label="Questions"
                handleTabbable={false}
              >
                {(question, row) => (
                  <QuestionEditor
                    question={question}
                    issues={shown.filter((i) => i.questionId === question.id)}
                    onChange={edit}
                    onChangeType={(type) => retype(question, type)}
                    onRemoveChoice={(choice, index) => removeChoice(question, choice, index)}
                    onTouch={(field) => touch(question.id, field)}
                    onDuplicate={() => duplicate(question)}
                    onDelete={() => remove(question)}
                    focusAfter={focusAfter}
                    onMoveKeyDown={row.moveKeyDown}
                  />
                )}
              </SortableList>
            </Rows>
            <AddRow>
              <AddQuestionMenu onAdd={add} />
            </AddRow>
          </>
        )}
      </Locked>

      <PublishDialog open={confirming} onOpenChange={setConfirming} impact={impact} versionNumber={nextVersion} onConfirm={() => void publish()} />
    </Wrap>
  );
}
