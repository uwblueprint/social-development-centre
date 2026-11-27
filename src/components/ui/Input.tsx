"use client";

import * as React from "react";
import { css, styled } from "next-yak";
import { isInvalid } from "./internal";
import { ErrorIcon } from "./Field";

const Wrapper = styled.span`
  position: relative;
  display: block;
  width: 100%;
`;

const StyledInput = styled.input<{ $invalid?: boolean; $quiet?: boolean }>`
  display: block;
  width: 100%;
  height: 40px;
  padding: 0 var(--space-3);
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-strong);
  background: var(--color-bg);
  color: var(--color-text);
  font-family: inherit;
  font-size: var(--text-sm);
  line-height: 1;

  &::placeholder {
    color: var(--color-text-muted);
  }

  &:hover:not(:disabled):not(:focus) {
    border-color: var(--color-text-muted);
  }

  &:focus-visible,
  &:focus {
    outline: none;
    border-color: var(--color-focus);
    box-shadow: var(--focus-ring-text);
  }

  /* Quiet: text on the page, no box at rest; a bottom line on hover, the active line on a click, the ring from the keyboard. */
  ${({ $quiet }) =>
    $quiet &&
    css`
      padding: 0;
      border-width: 0 0 1px;
      border-color: transparent;
      border-radius: 0;
      background: transparent;

      &:hover:not(:disabled):not(:focus) {
        border-color: var(--color-border-strong);
      }
    `}

  ${({ $invalid }) =>
    $invalid &&
    css`
      /* Constant border-width; the extra 1px comes from an inset shadow so
         the control doesn't shift layout when it becomes invalid. */
      padding-right: 36px;
      border-color: var(--color-danger);
      box-shadow: inset 0 0 0 1px var(--color-danger);

      &:focus-visible,
      &:focus {
        box-shadow:
          inset 0 0 0 1px var(--color-danger),
          var(--focus-ring-text-invalid);
      }
    `}

  /* Quiet and invalid: the bottom line turns danger and doubles (the icon says why), still no box. */
  ${({ $quiet, $invalid }) =>
    $quiet &&
    $invalid &&
    css`
      box-shadow: inset 0 -1px 0 var(--color-danger);

      &:focus-visible,
      &:focus {
        box-shadow:
          inset 0 -1px 0 var(--color-danger),
          var(--focus-ring-text-invalid);
      }
    `}

  &:disabled {
    background: var(--color-surface);
    color: var(--color-text-muted);
    cursor: not-allowed;
    border-color: transparent;
    background-image: var(--dashed-border);
    background-size: var(--dashed-border-size);
    background-position: var(--dashed-border-position);
    background-repeat: var(--dashed-border-repeat);
    background-origin: border-box;
  }
`;

const IconSlot = styled.span`
  position: absolute;
  top: 0;
  right: 0;
  height: 40px;
  width: 36px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--color-danger);
  pointer-events: none;
`;

export type InputProps = React.ComponentPropsWithoutRef<"input"> & {
  /** "quiet": no box at rest, a bottom line on hover and focus, for text edited in place (e.g. a list of options). Default "default". */
  appearance?: "default" | "quiet";
};

/**
 * Single-line text entry. Renders as a small wrapper around the native
 * `<input>` so an invalid value can show an error icon at the right edge
 * without changing the API: `ref` and all native props still forward to
 * the `<input>` itself.
 */
export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input(
  { "aria-invalid": ariaInvalid, appearance = "default", className, style, ...props },
  ref,
) {
  const invalid = isInvalid(ariaInvalid);
  return (
    <Wrapper className={className} style={style}>
      <StyledInput ref={ref} aria-invalid={ariaInvalid} $invalid={invalid} $quiet={appearance === "quiet"} {...props} />
      {invalid && (
        <IconSlot aria-hidden="true">
          <ErrorIcon />
        </IconSlot>
      )}
    </Wrapper>
  );
});
