"use client";

import * as React from "react";
import { keyframes, styled } from "next-yak";

/*
 * Short looping animations of one action, for the guides (after the product vignettes on rachelchen.tech/projects/notion):
 * a small mock of the screen on the same paper tile as the page illustrations, a pointer that moves and clicks, and
 * the result appearing. A guide places one with `:::demo <name>` and a caption (load.ts). Every part runs on one
 * 8-second cycle, so the keyframe percentages line up. With reduced motion, only the finished state shows.
 */

const Stage = styled.div`
  position: relative;
  aspect-ratio: 16 / 10;
  overflow: hidden;
  border-radius: var(--radius-lg);
  background:
    radial-gradient(120% 100% at 0% 0%, color-mix(in oklch, var(--tag-sky-text) 40%, var(--tag-sky-bg-strong)) 0%, transparent 70%),
    radial-gradient(120% 100% at 100% 100%, color-mix(in oklch, var(--tag-violet-text) 40%, var(--tag-violet-bg-strong)) 0%, transparent 70%),
    color-mix(in oklch, var(--tag-sky-text) 18%, var(--tag-sky-bg-strong));
  font-size: 11px;
  line-height: 1.3;
  color: var(--color-text);
  user-select: none;
`;

const Window = styled.div`
  position: absolute;
  inset: 12% 11%;
  display: grid;
  grid-template-rows: auto 1fr;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-bg);
  box-shadow: var(--shadow-md);
  overflow: hidden;
`;

const Bar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  border-bottom: 1px solid var(--color-border);
  font-weight: var(--weight-medium);
  font-size: 12px;
`;

const press = keyframes`
  0%, 23% { transform: scale(1); filter: none; }
  25% { transform: scale(0.94); filter: brightness(0.85); }
  28%, 100% { transform: scale(1); filter: none; }
`;

const FakeButton = styled.span`
  display: inline-block;
  padding: 4px 10px;
  border-radius: var(--radius-sm);
  background: var(--color-primary);
  color: var(--color-on-primary);
  font-size: 11px;
  font-weight: var(--weight-medium);
  animation: ${press} 8s var(--ease-out) infinite;

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`;

const pressSave = keyframes`
  0%, 63% { transform: scale(1); filter: none; }
  65% { transform: scale(0.94); filter: brightness(0.85); }
  68%, 100% { transform: scale(1); filter: none; }
`;

const SaveButton = styled(FakeButton)`
  animation-name: ${pressSave};
`;

const Rows = styled.div`
  display: grid;
  align-content: start;
`;

const Row = styled.div`
  display: flex;
  justify-content: space-between;
  padding: 7px 14px;
  border-bottom: 1px solid var(--color-border);
  color: var(--color-text-muted);

  b {
    font-weight: var(--weight-medium);
    color: var(--color-text);
  }
`;

const rowIn = keyframes`
  0%, 69% { max-height: 0; opacity: 0; background: var(--color-success-subtle); }
  73% { max-height: 40px; opacity: 1; background: var(--color-success-subtle); }
  88% { background: var(--color-success-subtle); }
  96%, 100% { max-height: 40px; opacity: 1; background: transparent; }
`;

const NewRow = styled(Row)`
  overflow: hidden;
  animation: ${rowIn} 8s var(--ease-out) infinite;

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`;

const dialogIn = keyframes`
  0%, 28% { opacity: 0; transform: translate(-50%, -46%) scale(0.96); visibility: hidden; }
  32% { opacity: 1; transform: translate(-50%, -50%) scale(1); visibility: visible; }
  66% { opacity: 1; transform: translate(-50%, -50%) scale(1); visibility: visible; }
  70%, 100% { opacity: 0; transform: translate(-50%, -48%) scale(0.98); visibility: hidden; }
`;

const overlayIn = keyframes`
  0%, 28% { opacity: 0; }
  32%, 66% { opacity: 0.5; }
  70%, 100% { opacity: 0; }
`;

const Overlay = styled.div`
  position: absolute;
  inset: 0;
  background: var(--color-overlay);
  opacity: 0;
  animation: ${overlayIn} 8s var(--ease-out) infinite;

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`;

const Dialog = styled.div`
  position: absolute;
  top: 50%;
  left: 50%;
  display: grid;
  gap: 8px;
  width: 52%;
  padding: 14px;
  border-radius: var(--radius-md);
  background: var(--color-bg);
  box-shadow: var(--shadow-lg);
  animation: ${dialogIn} 8s var(--ease-out) infinite;

  @media (prefers-reduced-motion: reduce) {
    animation: none;
    visibility: hidden;
  }
`;

const Label = styled.span`
  font-size: 10px;
  color: var(--color-text-muted);
`;

const Field = styled.div`
  padding: 5px 8px;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-sm);
  white-space: nowrap;
  overflow: hidden;
`;

/* The first name types between 35% and 40% of the cycle, the last name 41% to 46%, the email 47% to 57%. */
const typeName = keyframes`
  0%, 35% { clip-path: inset(0 100% 0 0); }
  40%, 100% { clip-path: inset(0 0 0 0); }
`;

const typeEmail = keyframes`
  0%, 47% { clip-path: inset(0 100% 0 0); }
  57%, 100% { clip-path: inset(0 0 0 0); }
`;

const Typed = styled.span`
  display: inline-block;
  animation: ${typeName} 8s steps(12, end) infinite;

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`;

const typeLast = keyframes`
  0%, 41% { clip-path: inset(0 100% 0 0); }
  46%, 100% { clip-path: inset(0 0 0 0); }
`;

const TypedLast = styled(Typed)`
  animation-name: ${typeLast};
`;

const Pair = styled.span`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;

  & > span {
    display: grid;
    gap: 4px;
  }
`;

const TypedEmail = styled(Typed)`
  animation-name: ${typeEmail};
`;

const toastIn = keyframes`
  0%, 70% { opacity: 0; transform: translateY(8px); }
  74%, 92% { opacity: 1; transform: translateY(0); }
  96%, 100% { opacity: 0; transform: translateY(4px); }
`;

const Toast = styled.div`
  position: absolute;
  right: 14%;
  bottom: 16%;
  padding: 7px 12px;
  border-radius: var(--radius-md);
  background: var(--color-text);
  color: var(--color-bg);
  box-shadow: var(--shadow-md);
  animation: ${toastIn} 8s var(--ease-out) infinite;

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`;

const pointerMove = keyframes`
  0% { left: 82%; top: 92%; opacity: 0; }
  6% { left: 82%; top: 92%; opacity: 1; }
  22%, 27% { left: 80%; top: 20%; }
  45% { left: 62%; top: 60%; }
  62%, 66% { left: 64%; top: 69%; }
  72% { left: 72%; top: 86%; opacity: 1; }
  80%, 100% { left: 72%; top: 86%; opacity: 0; }
`;

const pointerClick = keyframes`
  0%, 23% { transform: scale(1); }
  25% { transform: scale(0.85); }
  28%, 63% { transform: scale(1); }
  65% { transform: scale(0.85); }
  68%, 100% { transform: scale(1); }
`;

const Pointer = styled.span`
  position: absolute;
  z-index: 2;
  width: 16px;
  height: 20px;
  animation: ${pointerMove} 8s cubic-bezier(0.45, 0, 0.2, 1) infinite;

  svg {
    display: block;
    width: 100%;
    height: 100%;
    animation: ${pointerClick} 8s var(--ease-out) infinite;
  }
  path {
    fill: var(--color-bg);
    stroke: var(--color-text);
    stroke-width: 1.5;
    stroke-linejoin: round;
  }

  @media (prefers-reduced-motion: reduce) {
    display: none;
  }
`;

function Cursor() {
  return (
    <Pointer aria-hidden>
      <svg viewBox="0 0 16 20">
        <path d="M1.5 1.5v15l4-4 2.6 6 2.6-1.1-2.6-5.9h5.6z" />
      </svg>
    </Pointer>
  );
}

/** People: Add person, fill in the name and email, Save; the person appears at the top with a toast. */
function AddPerson() {
  return (
    <Stage role="img" aria-label="Selecting Add person, typing a first name, last name and email, then Add person adds them to the top of People.">
      <Window>
        <Bar>
          People
          <FakeButton>Add person</FakeButton>
        </Bar>
        <Rows>
          <NewRow>
            <b>Maya Chen</b>
            <span>maya@example.org</span>
          </NewRow>
          <Row>
            <b>Amara Okafor</b>
            <span>amara@example.org</span>
          </Row>
          <Row>
            <b>Ben Tran</b>
            <span>ben@example.org</span>
          </Row>
          <Row>
            <b>Chloe Martin</b>
            <span>chloe@example.org</span>
          </Row>
        </Rows>
      </Window>
      <Overlay />
      <Dialog>
        <b>Add person</b>
        <Pair>
          <span>
            <Label>First name</Label>
            <Field>
              <Typed>Maya</Typed>
            </Field>
          </span>
          <span>
            <Label>Last name</Label>
            <Field>
              <TypedLast>Chen</TypedLast>
            </Field>
          </span>
        </Pair>
        <Label>Email</Label>
        <Field>
          <TypedEmail>maya@example.org</TypedEmail>
        </Field>
        <span style={{ justifySelf: "end" }}>
          <SaveButton>Add person</SaveButton>
        </span>
      </Dialog>
      <Toast>Added Maya Chen</Toast>
      <Cursor />
    </Stage>
  );
}

export const DEMOS: Record<string, React.ComponentType> = {
  "add-person": AddPerson,
};
