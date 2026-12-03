"use client";

import * as React from "react";
import { styled } from "next-yak";
import { ArrowLeft, CircleAlert, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Progress } from "@/components/ui/Progress";
import { celebrate } from "@/lib/celebrate";
import { Envelope } from "@/features/intake/components/Envelope";
import { Goose } from "@/features/intake/components/Goose";
import type { ActionResult, Answer, AnswerValue, SurveyVersion } from "../model";
import { otherIsBlank, QuestionInput, toDraft, toValue, type Draft } from "./QuestionInput";
import { Actions, Celebration, Desk, HEADING_ID, Heading, Lead, Step, SurveyPaper } from "./SurveyShell";
import { surveyCopy } from "./surveyCopy";

/*
 * The public survey as the intake letter: an envelope, then one question per page, each saved when they
 * move on, so closing the tab loses nothing and reopening the link continues where they stopped.
 * Reads the welcome letter and the questions from the version their invite was pinned to.
 */

/** The three writes. The real page passes the server actions; the design screen passes demo ones. */
export interface SurveyActions {
  saveAnswer: (token: string, questionId: string, value: AnswerValue | null, ms: number) => Promise<ActionResult>;
  viewQuestion: (token: string, questionId: string) => Promise<ActionResult | void>;
  finishSurvey: (token: string) => Promise<ActionResult>;
}

const ProgressBlock = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin-top: var(--space-2);
`;

const Body = styled.form`
  display: flex;
  flex: 1;
  flex-direction: column;
`;

const SmallText = styled.p`
  margin: 0;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
`;

const Notice = styled.div`
  display: flex;
  align-items: flex-start;
  gap: var(--space-2);
  padding: var(--space-3);
  border: 1px solid var(--color-danger-border);
  border-radius: var(--radius-md);
  background: var(--color-danger-subtle);
  color: var(--color-danger);
  font-size: var(--text-sm);

  svg {
    flex-shrink: 0;
    margin-top: 2px;
  }
  p {
    flex: 1;
    margin: 0;
  }
`;

const subscribeOnline = (notify: () => void) => {
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  return () => {
    window.removeEventListener("online", notify);
    window.removeEventListener("offline", notify);
  };
};
const useOnline = () =>
  React.useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );

type StepId = "envelope" | "welcome" | "done" | number;
type SaveError = "failed" | "offline" | "required" | null;

export function SurveyForm({
  token,
  firstName,
  version,
  answers,
  actions,
}: {
  token: string;
  firstName: string | null;
  version: SurveyVersion;
  /** What they've already answered, so reopening the link continues. */
  answers: Answer[];
  actions: SurveyActions;
}) {
  const { questions } = version;
  const resuming = answers.length > 0;
  const [step, setStep] = React.useState<StepId>(resuming ? "welcome" : "envelope");
  const [drafts, setDrafts] = React.useState<Record<string, Draft>>(() =>
    Object.fromEntries(questions.map((q) => [q.id, toDraft(q, answers.find((a) => a.questionId === q.id)?.value)])),
  );
  const [error, setError] = React.useState<SaveError>(null);
  /** Why the last save was refused, in the server's words (already finished, closed, too fast, a bad answer). */
  const [refusal, setRefusal] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const online = useOnline();
  const shownAt = React.useRef(0);
  // The latest actions without re-running the effect below when the parent passes a new object.
  const actionsRef = React.useRef(actions);
  React.useEffect(() => {
    actionsRef.current = actions;
  });
  const first = React.useRef(true);

  const index = typeof step === "number" ? step : -1;
  const question = index >= 0 ? questions[index] : null;

  // The first question without an answer; if every one has an answer, the last, so they can finish.
  const startIndex = React.useMemo(() => {
    const done = new Set(answers.map((a) => a.questionId));
    const next = questions.findIndex((q) => !done.has(q.id));
    return next === -1 ? Math.max(0, questions.length - 1) : next;
  }, [answers, questions]);

  // Each question page: tell the server it was seen (for "reached"), start its clock, move focus to the heading.
  React.useEffect(() => {
    if (!question) return;
    shownAt.current = performance.now();
    void actionsRef.current.viewQuestion(token, question.id);
  }, [question, token]);

  React.useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    document.getElementById(HEADING_ID)?.focus();
    if (step === "done") celebrate();
  }, [step]);

  // On a phone the notice can land under the sticky buttons: bring it into view.
  const notice = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (error) notice.current?.scrollIntoView({ block: "center" });
  }, [error]);

  const setDraft = (draft: Draft) => {
    if (!question) return;
    setError(null);
    setDrafts((current) => ({ ...current, [question.id]: draft }));
  };

  async function advance() {
    if (!question || saving) return;
    const value = toValue(drafts[question.id]);
    if ((value === null && question.required) || otherIsBlank(drafts[question.id])) return setError("required");
    if (!navigator.onLine) return setError("offline");

    setSaving(true);
    setError(null);
    const ms = Math.max(0, Math.round(performance.now() - shownAt.current));
    let result: ActionResult;
    try {
      result = await actions.saveAnswer(token, question.id, value, ms);
      if (result.status === "success" && index === questions.length - 1) result = await actions.finishSurvey(token);
    } catch {
      result = { status: "error", message: surveyCopy.errors.saveFailed };
    }
    setSaving(false);
    if (result.status !== "success") {
      setRefusal(result.message || null);
      return setError("failed");
    }
    setStep(index === questions.length - 1 ? "done" : index + 1);
  }

  function back() {
    // A save in flight finishes by moving forward; going back now would be undone by it.
    if (saving) return;
    setError(null);
    setStep(index === 0 ? "welcome" : index - 1);
  }

  if (step === "envelope") {
    return (
      <Desk>
        <Envelope copy={{ ...surveyCopy.envelope, letterTitle: surveyCopy.title }} onOpened={() => setStep("welcome")} />
      </Desk>
    );
  }

  const pageError = error === "required" && question && drafts[question.id].kind !== "text" ? surveyCopy.errors.required : null;
  const fieldError = error === "required" && question && drafts[question.id].kind === "text" ? surveyCopy.errors.required : undefined;
  const empty = question ? toValue(drafts[question.id]) === null : false;
  const last = index === questions.length - 1;
  const nextLabel = empty && !question?.required ? surveyCopy.skip : last ? surveyCopy.finish : surveyCopy.next;

  return (
    <Desk>
      <SurveyPaper>
        {question && (
          <ProgressBlock>
            <Progress value={index} max={questions.length} aria-label={surveyCopy.progressLabel} />
            <SmallText>{surveyCopy.progress(index + 1, questions.length)}</SmallText>
          </ProgressBlock>
        )}

        {step === "welcome" && (
          <>
            <Step>
              <Heading id={HEADING_ID} tabIndex={-1}>
                {resuming ? surveyCopy.welcome.back(firstName) : surveyCopy.welcome.hello(firstName)}
              </Heading>
              <Lead>{version.intro}</Lead>
            </Step>
            <Actions>
              <Button type="button" $size="lg" onClick={() => setStep(resuming ? startIndex : 0)}>
                {resuming ? surveyCopy.welcome.resume : surveyCopy.welcome.start}
              </Button>
            </Actions>
          </>
        )}

        {step === "done" && (
          <Celebration>
            <Goose label={surveyCopy.done.goose} />
            <Heading id={HEADING_ID} tabIndex={-1}>
              {surveyCopy.done.heading(firstName)}
            </Heading>
            <p>{surveyCopy.done.body}</p>
          </Celebration>
        )}

        {question && (
          <Body
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void advance();
            }}
          >
            <Step key={question.id}>
              <Heading id={HEADING_ID} tabIndex={-1}>
                {question.prompt}
              </Heading>
              {question.required && <SmallText>{surveyCopy.required}</SmallText>}
              <QuestionInput question={question} draft={drafts[question.id]} onChange={setDraft} headingId={HEADING_ID} error={fieldError} />
              {pageError && (
                <Notice role="alert" ref={notice}>
                  <Icon icon={CircleAlert} size={16} />
                  <p>{pageError}</p>
                </Notice>
              )}
              {(error === "failed" || error === "offline" || !online) && (
                <Notice role="alert" ref={notice}>
                  <Icon icon={error === "failed" ? CircleAlert : WifiOff} size={16} />
                  <p>{error === "failed" ? (refusal ?? surveyCopy.errors.saveFailed) : surveyCopy.errors.offline}</p>
                  {error === "failed" && (
                    <Button type="button" $size="sm" $variant="outline" onClick={() => void advance()}>
                      {surveyCopy.tryAgain}
                    </Button>
                  )}
                </Notice>
              )}
            </Step>
            <Actions>
              <Button type="button" $variant="outline" $size="lg" onClick={back}>
                <Icon icon={ArrowLeft} size={16} />
                {surveyCopy.back}
              </Button>
              <Button type="submit" $size="lg" $variant={empty && !question.required ? "secondary" : undefined} aria-busy={saving || undefined} aria-disabled={saving || undefined}>
                {nextLabel}
              </Button>
            </Actions>
          </Body>
        )}
      </SurveyPaper>
    </Desk>
  );
}
