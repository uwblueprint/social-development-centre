"use client";

import * as React from "react";
import { styled } from "next-yak";
import { Plus } from "lucide-react";
import { Button, CancelButton } from "@/components/ui/Button";
import { ColorSwatchPicker } from "@/components/ui/ColorSwatchPicker";
import { DisabledReason } from "@/components/ui/DisabledReason";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/Input";
import { MAX_TAG_NAME, tagKey } from "@/lib/tagMatch";
import { Popover, PopoverActions, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/Popover";
import type { StateLab } from "@/app/design/_state-lab/useStateLab";
import { BusyButton, SubmitNote, useSubmit } from "../people/DialogStates";
import type { TagColor } from "./data";
import { NAME_TAKEN, PICKER_COLORS } from "./parts";

/* The kit popover is 280px; this one holds a name field and a row of six swatches, so it's wider. The form fills it. */
const Content = styled(PopoverContent)`
  && {
    width: min(calc(100vw - var(--space-6)), calc(var(--space-8) * 5.5));
  }
`;

const Form = styled.form`
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  width: 100%;
  min-width: 0;
`;

const Group = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
`;

const GroupLabel = styled.span`
  font-size: var(--text-sm);
  font-weight: var(--weight-medium);
  line-height: var(--leading-ui);
  color: var(--color-text);
`;

const sameName = (a: string, b: string) => tagKey(a) === tagKey(b);

/**
 * New tag: a name and a colour, in a popover under the button. The same checks as renaming on the list: a blank
 * name asks for one, a name already in use (any case) says so. `onCreate` resolves to the server's error for the
 * name, or null once it's made.
 */
export function NewTag({
  names,
  lab,
  offlineReason,
  onCreate,
}: {
  names: string[];
  lab: Pick<StateLab<never>, "saving" | "saveFailed" | "sessionExpired" | "offline" | "conflict">;
  offlineReason: string | null;
  onCreate: (name: string, color: TagColor) => Promise<string | null>;
}) {
  const [open, setOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [color, setColor] = React.useState<TagColor>(undefined);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const submit = useSubmit(lab);

  const reset = () => {
    setName("");
    setColor(undefined);
    setError(null);
  };

  function create(e: React.FormEvent) {
    e.preventDefault();
    if (busy || submit.busy) return;
    const next = name.trim();
    if (!next) return setError("Enter a tag name.");
    if (names.some((n) => sameName(n, next))) return setError(NAME_TAKEN);
    submit.run(async () => {
      setBusy(true);
      const failed = await onCreate(next, color);
      setBusy(false);
      if (failed) return setError(failed);
      setOpen(false);
      reset();
    });
  }

  const trigger = (
    <Button type="button">
      <Icon icon={Plus} size={16} />
      New tag
    </Button>
  );
  if (offlineReason) {
    return (
      <DisabledReason reason={offlineReason}>
        <Button type="button" disabled>
          <Icon icon={Plus} size={16} />
          New tag
        </Button>
      </DisabledReason>
    );
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        // The typed name and colour stay for next time: the popover also closes when something else takes focus, like the offline dialog.
        if (!next) setError(null);
      }}
    >
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <Content align="end" showArrow={false} aria-label="New tag">
        <Form onSubmit={create} noValidate>
          <Field label="Name" error={error}>
            {(props) => (
              <Input
                {...props}
                autoComplete="off"
                maxLength={MAX_TAG_NAME}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError(null);
                }}
              />
            )}
          </Field>
          <Group>
            <GroupLabel aria-hidden="true">Colour</GroupLabel>
            <ColorSwatchPicker aria-label="Colour" value={color} onValueChange={setColor} colors={PICKER_COLORS} />
          </Group>
          <SubmitNote submit={submit} />
          <PopoverActions>
            <PopoverClose asChild>
              <CancelButton type="button" />
            </PopoverClose>
            <BusyButton busy={busy || submit.busy} icon={Plus}>
              Create tag
            </BusyButton>
          </PopoverActions>
        </Form>
      </Content>
    </Popover>
  );
}
