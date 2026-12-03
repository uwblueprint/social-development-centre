"use client";

import type { ReactNode } from "react";
import Image from "next/image";
import { keyframes, styled } from "next-yak";
import { Button } from "@/components/ui/Button";
import { Goose } from "@/features/intake/components/Goose";
import { surveyCopy } from "./surveyCopy";

/*
 * The survey's paper: the same doodled desk and sheet as the intake letter (src/features/intake), so the two
 * feel like one. Its layout styles are repeated here rather than exported from IntakeForm, which stays as it is.
 */

const fadeUp = keyframes`
  from {
    opacity: 0;
    translate: 0 var(--enter-offset);
  }
`;
const sheetIn = keyframes`
  from {
    opacity: 0;
    transform: translateY(var(--space-6)) scale(0.96);
  }
`;

/* The kit components inside re-point their backgrounds at the paper, as on the intake page. */
export const Desk = styled.div`
  --color-bg: var(--intake-paper);
  --color-bg-hover: var(--intake-paper-tint);
  display: flex;
  flex-direction: column;
  min-height: 100dvh;
  background-color: var(--intake-desk);
  background-image: radial-gradient(var(--intake-desk-dot) 1px, transparent 1.2px);
  background-size: var(--space-5) var(--space-5);
  color: var(--color-text);
  font-family: var(--font-intake-body);
  line-height: var(--leading-body);
`;

const Paper = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
  width: 100%;
  max-width: 40rem;
  min-height: calc(100dvh - var(--space-4) * 2);
  margin: var(--space-4) auto;
  padding: var(--space-5) var(--space-5) 0;
  border: 2px solid var(--intake-ink);
  border-radius: var(--radius-intake-sheet);
  background: var(--intake-paper);
  box-shadow: var(--shadow-intake-sheet);
  animation: ${sheetIn} var(--duration-enter) var(--ease-spring) both;

  @media (max-width: 40rem) {
    min-height: 100dvh;
    margin: 0;
    padding: var(--space-4) var(--space-4) 0;
    border: 0;
    border-radius: 0;
    box-shadow: none;
  }
`;

const Logos = styled.div`
  display: flex;
  align-items: flex-end;

  img {
    width: auto;
    height: var(--space-8);
  }
  @media (max-height: 45rem), (max-width: 40rem) {
    img {
      height: var(--space-7);
    }
  }
`;

export const Step = styled.div`
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--space-4);
  padding-bottom: var(--space-5);
  animation: ${fadeUp} var(--duration-enter) var(--ease) both;
`;

export const Heading = styled.h1`
  margin: 0;
  font-family: var(--font-intake-display);
  font-size: var(--text-xl);
  font-weight: var(--weight-regular);
  line-height: var(--leading-heading);
  overflow-wrap: anywhere;

  &:focus {
    outline: none;
  }
`;

/* The welcome letter keeps the line breaks its admin typed. */
export const Lead = styled.p`
  margin: 0;
  max-width: 60ch;
  white-space: pre-line;
  overflow-wrap: anywhere;
  font-size: var(--text-md);
  color: var(--color-text-muted);
`;

/* Stays in view on a phone, so the next step is never below a long list. */
export const Actions = styled.div`
  position: sticky;
  bottom: 0;
  display: flex;
  gap: var(--space-2);
  margin: 0 calc(var(--space-5) * -1);
  padding: var(--space-3) var(--space-5) var(--space-4);
  background: var(--intake-paper);

  > :last-child {
    flex: 1;
  }
  @media (max-width: 40rem) {
    margin: 0 calc(var(--space-4) * -1);
    padding: var(--space-3) var(--space-4) var(--space-4);
  }
`;

const Celebration = styled.div`
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-3);
  padding-bottom: var(--space-6);
  text-align: center;

  > p {
    margin: 0;
    max-width: 36rem;
    font-size: var(--text-md);
    color: var(--color-text-muted);
  }
`;

export const HEADING_ID = "survey-heading";

/** The sheet of paper with the SDC logo on it. */
export function SurveyPaper({ children }: { children: ReactNode }) {
  return (
    <Paper>
      <Logos>
        <Image src="/brand/sdc-logo-transparent.png" alt={surveyCopy.logo} width={800} height={628} loading="eager" />
      </Logos>
      {children}
    </Paper>
  );
}

/** A full page with nothing to fill in: "already finished", "closed", "not found". */
export function SurveyMessage({ heading, body, goose, retry }: { heading: string; body: string; goose?: string; retry?: string }) {
  return (
    <Desk>
      <SurveyPaper>
        <Celebration>
          {goose && <Goose label={goose} />}
          <Heading id={HEADING_ID}>{heading}</Heading>
          <p>{body}</p>
          {retry && (
            <Button type="button" $variant="outline" onClick={() => window.location.reload()}>
              {retry}
            </Button>
          )}
        </Celebration>
      </SurveyPaper>
    </Desk>
  );
}

export { Celebration };
