"use client";

import * as React from "react";
import { styled } from "next-yak";
import { characterCountText, useFieldCounter } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";

/* Outside a Field: under the input, right-aligned like the Field's. */
const Counter = styled.span`
  align-self: flex-end;
  font-size: var(--text-xs);
  line-height: var(--leading-ui);
  color: var(--color-text-muted);

  &[data-warning] {
    color: var(--color-danger);
    font-weight: var(--weight-medium);
  }
`;

const VisuallyHidden = styled.span`
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
`;

/**
 * The kit Input with the kit Textarea's counter: "N characters left" once a quarter of the limit is left,
 * on the Field's hint line inside a Field, or under the input without one, and turns danger near the end. Announced at 20, 10 and 0 left.
 * The kit Input has no counter yet; ask the design-system owner whether it should get this.
 */
export function CountedInput({
  maxLength,
  value,
  "aria-describedby": describedBy,
  ...props
}: React.ComponentProps<typeof Input> & { maxLength: number; value: string; id: string }) {
  const remaining = Math.max(0, maxLength - value.length);
  const warning = remaining <= maxLength * 0.1;
  const visible = remaining <= maxLength * 0.25;
  const hosted = useFieldCounter({ remaining, warning, visible });

  const last = React.useRef(remaining);
  const [announcement, setAnnouncement] = React.useState("");
  React.useEffect(() => {
    const prev = last.current;
    last.current = remaining;
    if (remaining === prev) return;
    for (const threshold of [0, 10, 20]) {
      if (remaining <= threshold && prev > threshold) {
        setAnnouncement(remaining === 1 ? "1 character left" : `${remaining} characters left`);
        break;
      }
    }
  }, [remaining]);

  const ids = [describedBy, visible ? `${props.id}-counter` : null].filter(Boolean).join(" ");
  return (
    <>
      <Input {...props} value={value} maxLength={maxLength} aria-describedby={ids || undefined} />
      {!hosted && visible && (
        <Counter id={`${props.id}-counter`} data-warning={warning ? "" : undefined}>
          {characterCountText(remaining)}
        </Counter>
      )}
      <VisuallyHidden aria-live="polite">{announcement}</VisuallyHidden>
    </>
  );
}
