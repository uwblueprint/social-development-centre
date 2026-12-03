"use client";

import * as React from "react";
import { styled } from "next-yak";
import { SurveyForm, type SurveyActions } from "@/features/community-survey/components/SurveyForm";
import { SurveyMessage } from "@/features/community-survey/components/SurveyShell";
import { surveyCopy } from "@/features/community-survey/components/surveyCopy";
import { DEMO_VERSIONS, demoInviteAnswers } from "@/features/community-survey/demo/responses";
import type { SurveyVersion } from "@/features/community-survey/model";
import { useStateLab } from "../../_state-lab/useStateLab";

/* The member layout is one narrow column; the letter needs the whole window, so it sits over it. */
const Frame = styled.div`
  position: fixed;
  inset: 0;
  z-index: var(--z-sticky);
  overflow-y: auto;
`;

const LONG = "Wolfeschlegelsteinhausenbergerdorff ";

/** The letter, every prompt and every choice run long, to see the wrapping. */
function withLongText(version: SurveyVersion): SurveyVersion {
  return {
    ...version,
    intro: `${version.intro}
${LONG.repeat(12)}`,
    questions: version.questions.map((q) => ({
      ...q,
      prompt: `${q.prompt} ${LONG.repeat(3)}`,
      choices: q.choices.map((c) => ({ ...c, label: `${c.label} ${LONG.repeat(2)}` })),
    })),
  };
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function SurveyDesign() {
  const lab = useStateLab({
    data: [
      { id: "resuming", label: "Resuming", description: "They answered two questions earlier; the link continues from the third." },
      { id: "finished", label: "Already finished", description: "The link is opened again after finishing: thank them, no form." },
      { id: "closed", label: "Link closed", description: "Older than the link lifetime, or the person left SDC." },
    ],
    notApplicable: [
      "loading", "slowLoading", "loadFailed", "empty", "noPermission", "sessionExpired", "offline", "reconnecting", "readOnly",
      "sectionFailed", "sectionEmpty", "partialData", "staleData", "manyItems", "singleItem", "saving", "conflict",
      "validationError", "rateLimited", "actionDenied", "undoExpired",
    ],
  });

  // Read inside the demo actions at call time, so switching the lab never needs a remount to fail the next save.
  const failing = React.useRef(lab.saveFailed);
  React.useEffect(() => {
    failing.current = lab.saveFailed;
  });
  const actions = React.useMemo<SurveyActions>(
    () => ({
      saveAnswer: async () => {
        await wait(350);
        return failing.current ? { status: "error", message: surveyCopy.errors.saveFailed } : { status: "success" };
      },
      viewQuestion: async () => ({ status: "success" }),
      finishSurvey: async () => {
        await wait(350);
        return failing.current ? { status: "error", message: surveyCopy.errors.saveFailed } : { status: "success" };
      },
    }),
    [],
  );

  const version = lab.longText ? withLongText(DEMO_VERSIONS[1]) : DEMO_VERSIONS[1];
  const resuming = lab.is("resuming");
  const answers = React.useMemo(() => (resuming ? demoInviteAnswers(2) : []), [resuming]);

  return (
    <Frame>
      {lab.notFound ? (
        <SurveyMessage heading={surveyCopy.notFound.heading} body={surveyCopy.notFound.body} />
      ) : lab.is("closed") ? (
        <SurveyMessage heading={surveyCopy.closed.heading} body={surveyCopy.closed.body} />
      ) : lab.is("finished") ? (
        <SurveyMessage heading={surveyCopy.finished.heading("Maya")} body={surveyCopy.finished.body} goose={surveyCopy.done.goose} />
      ) : (
        <SurveyForm key={`${resuming}-${lab.longText}`} token="demo" firstName="Maya" version={version} answers={answers} actions={actions} />
      )}
    </Frame>
  );
}
