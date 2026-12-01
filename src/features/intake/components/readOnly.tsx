"use client";

import * as React from "react";

/*
 * Read-only answers: the intake letter's own controls showing someone's answer, not asking for one (the admin's
 * Community survey response view). TopicRanking, CheckCardGroup and OtherChoice each take a `readOnly` prop; this
 * context sets it for every one of them inside, for screens that render them through another component
 * (QuestionInput). Off everywhere else, so the public intake form and survey are unchanged.
 */
const ReadOnlyContext = React.createContext(false);

export function ReadOnlyAnswers({ children }: { children: React.ReactNode }) {
  return <ReadOnlyContext.Provider value={true}>{children}</ReadOnlyContext.Provider>;
}

/** The component's own `readOnly` prop when it's set, otherwise whether it's inside ReadOnlyAnswers. */
export function useReadOnly(prop?: boolean) {
  const inherited = React.useContext(ReadOnlyContext);
  return prop ?? inherited;
}
