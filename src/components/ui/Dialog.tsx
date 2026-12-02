"use client";

import { keyframes, styled } from "next-yak";
import { Dialog as DialogPrimitive } from "radix-ui";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { Icon } from "./Icon";
import { keepOpenForBugBash } from "./internal";
import { keepEscapeForTagSelection } from "./TagInput";

// Calm enter and exit: fade plus a 4px rise (no scale); exit is a faster fade. See docs/design/motion.md. Radix keeps the element mounted until the exit animation ends.
const overlayShow = keyframes`
  from { opacity: 0; }
  to { opacity: 1; }
`;

const overlayHide = keyframes`
  from { opacity: 1; }
  to { opacity: 0; }
`;

const contentShow = keyframes`
  from { opacity: 0; transform: translate(-50%, calc(-50% + var(--space-1))); }
  to { opacity: 1; transform: translate(-50%, -50%); }
`;

const contentHide = keyframes`
  from { opacity: 1; transform: translate(-50%, -50%); }
  to { opacity: 0; transform: translate(-50%, calc(-50% + var(--space-1))); }
`;

const Overlay = styled(DialogPrimitive.Overlay)`
  position: fixed;
  inset: 0;
  background: var(--color-overlay);
  /* Dialogs and sheets blur what's behind them (see tokens: --overlay-blur). */
  backdrop-filter: blur(var(--overlay-blur));
  z-index: var(--z-modal);
  animation: ${overlayShow} var(--duration) var(--ease-out);

  &[data-state="closed"] {
    animation: ${overlayHide} var(--duration-fast) var(--ease-in) forwards;
  }
`;

const Content = styled(DialogPrimitive.Content)`
  position: fixed;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 90vw;
  max-width: 480px;
  max-height: 85vh;
  overflow-y: auto;
  background: var(--color-surface-raised);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lg);
  padding: 20px;
  z-index: var(--z-modal);
  animation: ${contentShow} var(--duration) var(--ease-out);

  &[data-state="closed"] {
    animation: ${contentHide} var(--duration-fast) var(--ease-in) forwards;
  }

  &:focus {
    outline: none;
  }
`;

/* Full screen: for a whole tool (an editor) that needs the room, not for a question or a short form. */
const fullShow = keyframes`
  from { opacity: 0; transform: translateY(var(--space-1)); }
  to { opacity: 1; transform: none; }
`;

const fullHide = keyframes`
  from { opacity: 1; transform: none; }
  to { opacity: 0; transform: translateY(var(--space-1)); }
`;

const FullContent = styled(DialogPrimitive.Content)`
  position: fixed;
  inset: 0;
  overflow-y: auto;
  background: var(--color-bg);
  /* No top padding: a sticky bar inside sticks to the very top, with nothing scrolling through above it.
     Content brings its own top space. */
  padding: 0 var(--space-6) var(--space-8);
  z-index: var(--z-modal);
  animation: ${fullShow} var(--duration) var(--ease-out);

  &[data-state="closed"] {
    animation: ${fullHide} var(--duration-fast) var(--ease-in) forwards;
  }

  &:focus {
    outline: none;
  }

  @media (max-width: 767px) {
    padding: 0 var(--space-4) var(--space-6);
  }
`;

/* Full screen: the close button stays put in the corner while the content scrolls, above any sticky bar. */
const FullCloseButton = styled(DialogPrimitive.Close)`
  all: unset;
  position: fixed;
  top: var(--space-3);
  right: var(--space-3);
  z-index: calc(var(--z-modal) + 1);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--space-6);
  height: var(--space-6);
  border-radius: var(--radius-full);
  background: var(--color-bg);
  color: var(--color-text-muted);
  cursor: pointer;

  &:hover {
    background: var(--color-bg-hover);
    color: var(--color-text);
  }
  &:focus-visible {
    box-shadow: var(--focus-ring);
  }
`;

const CloseButton = styled(DialogPrimitive.Close)`
  all: unset;
  position: absolute;
  top: 14px;
  right: 14px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: var(--radius-full);
  color: var(--color-text-muted);
  cursor: pointer;

  &:hover {
    background: var(--color-bg-hover);
    color: var(--color-text);
  }
  &:focus-visible {
    box-shadow: var(--focus-ring);
  }
`;

const Title = styled(DialogPrimitive.Title)`
  /* A name with no spaces (a long link, an email address) wraps instead of running under the close button. */
  overflow-wrap: anywhere;
  /* 16px to whatever follows; 8px when a description follows (owner, Nov 2026). */
  margin: 0 0 var(--space-4);
  &:has(+ p) {
    margin-bottom: var(--space-2);
  }
  font-size: var(--text-lg);
  font-weight: var(--weight-medium);
  line-height: var(--leading-heading);
  letter-spacing: var(--tracking-tight);
  color: var(--color-text);
  padding-right: var(--space-6);
`;

const Description = styled(DialogPrimitive.Description)`
  margin: 0 0 20px;
  font-size: var(--text-sm);
  line-height: var(--leading-body);
  color: var(--color-text-muted);
`;

const Actions = styled.div`
  display: flex;
  justify-content: flex-end;
  gap: var(--space-3);
  margin-top: var(--space-5);
  /* Cancel sits on the far left, lined up with the content, away from the action (owner, Nov 2026). */
  & > [data-cancel],
  & > [data-back],
  & > :has(> [data-cancel], > [data-back]) {
    order: -1;
    margin-inline-end: auto;
  }
`;

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;
export const DialogTitle = Title;
export const DialogDescription = Description;
export const DialogActions = Actions;

export function DialogContent({
  children,
  onEscapeKeyDown,
  size = "default",
  showClose = true,
  ...props
}: DialogPrimitive.DialogContentProps & {
  children: ReactNode;
  /** "full" covers the whole screen, for an editor that needs the room. */
  size?: "default" | "full";
  /** False when the content brings its own way out (a back arrow with DialogClose). */
  showClose?: boolean;
}) {
  const Box = size === "full" ? FullContent : Content;
  return (
    <DialogPrimitive.Portal>
      {size === "default" && <Overlay />}
      <Box
        {...keepOpenForBugBash(props)}
        onEscapeKeyDown={(event) => {
          keepEscapeForTagSelection(event);
          if (!event.defaultPrevented) onEscapeKeyDown?.(event);
        }}
      >
        {children}
        {!showClose ? null : size === "full" ? (
          <FullCloseButton aria-label="Close">
            <Icon icon={X} size={16} />
          </FullCloseButton>
        ) : (
          <CloseButton aria-label="Close">
            <Icon icon={X} size={16} />
          </CloseButton>
        )}
      </Box>
    </DialogPrimitive.Portal>
  );
}
