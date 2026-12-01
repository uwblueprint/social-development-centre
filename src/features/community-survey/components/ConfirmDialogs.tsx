"use client";

import { styled } from "next-yak";
import { Button, CancelButton } from "@/components/ui/Button";
import { Dialog, DialogActions, DialogClose, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { listNames, quoted, typePhrase, type PublishImpact } from "./editorState";
import { PUBLISH_BUTTON_ID } from "./PublishBar";

const Points = styled.ul`
  margin: var(--space-3) 0 0;
  padding-left: var(--space-5);
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  font-size: var(--text-sm);
  line-height: var(--leading-body);
  color: var(--color-text);
`;

/** What happens, in a few plain lines, only when it's worth a pause. */
export function PublishDialog({
  open,
  onOpenChange,
  impact,
  versionNumber,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  impact: PublishImpact;
  versionNumber: number;
  onConfirm: () => void;
}) {
  const { inProgress, restarted, removed } = impact;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.target as HTMLElement).focus();
        }}
        // Publish opens it without being its trigger, so Radix has nowhere to send the cursor back: send it to Publish.
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          document.getElementById(PUBLISH_BUTTON_ID)?.focus();
        }}
      >
        <DialogTitle>Publish version {versionNumber}?</DialogTitle>
        <Points>
          {inProgress > 0 && (
            <li>
              {inProgress} {inProgress === 1 ? "person is" : "people are"} still answering. They keep the questions they were sent
            </li>
          )}
          {restarted.map((r) => (
            <li key={r.prompt}>
              Changing {quoted(r.prompt)} to {typePhrase(r.type)} starts it fresh in Answers
            </li>
          ))}
          {removed.map((r) => (
            <li key={r.prompt}>
              {quoted(r.prompt)} no longer offers {listNames(r.labels)}. Past answers stay
            </li>
          ))}
        </Points>
        <DialogActions>
          <DialogClose asChild>
            <CancelButton />
          </DialogClose>
          <Button type="button" onClick={onConfirm}>
            Publish version {versionNumber}
          </Button>
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Asked when they go back with unpublished changes (the back arrow, Escape, browser Back). Closing the browser tab
 * doesn't ask: it just drops them. Opens focused on itself, never on a button.
 */
export function DiscardDialog({
  open,
  onOpenChange,
  onDiscard,
}: {
  open: boolean;
  /** false: Keep editing (or Escape); they stay in the editor. */
  onOpenChange: (open: boolean) => void;
  /** Discard changes: close the editor and drop the edits. */
  onDiscard: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.target as HTMLElement).focus();
        }}
      >
        <DialogTitle>Discard your changes?</DialogTitle>
        <DialogActions>
          <DialogClose asChild>
            <CancelButton>Keep editing</CancelButton>
          </DialogClose>
          <Button type="button" $variant="danger" onClick={onDiscard}>
            Discard changes
          </Button>
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
}
