"use client";

import * as React from "react";
import { styled } from "next-yak";
import { useFieldCounter } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";

const VisuallyHidden = styled.span`
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
`;

/**
 * The kit Input with the kit Textarea's counter: inside a Field it shows "N characters left" on the hint
 * line once a quarter of the limit is left, and turns danger near the end. Announced at 20, 10 and 0 left.
 * The kit Input has no counter yet; ask the design-system owner whether it should get this.
 */
export function CountedInput({
  maxLength,
  value,
  "aria-describedby": describedBy,
  ...props
}: React.ComponentProps<typeof Input> & { maxLength: number; value: string; id: string }) {
  const remaining = Math.max(0, maxLength - value.length);
  const shown = useFieldCounter({ remaining, warning: remaining <= maxLength * 0.1, visible: remaining <= maxLength * 0.25 });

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

  const ids = [describedBy, shown ? `${props.id}-counter` : null].filter(Boolean).join(" ");
  return (
    <>
      <Input {...props} value={value} maxLength={maxLength} aria-describedby={ids || undefined} />
      <VisuallyHidden aria-live="polite">{announcement}</VisuallyHidden>
    </>
  );
}
