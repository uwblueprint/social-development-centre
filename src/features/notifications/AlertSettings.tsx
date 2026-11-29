"use client";

import * as React from "react";
import { CircleAlert } from "lucide-react";
import { styled } from "next-yak";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { TagCombobox } from "@/components/ui/TagCombobox";
import { useToast } from "@/components/ui/Toast";
import { FormError } from "@/features/auth/AuthScreen";
import { Cell, Row, RowLabel, Section, SectionTitle } from "@/features/account/layout";
import { saveAlerts } from "./alertActions";
import { ALERTS, ALERT_GROUPS, ALERT_GROUP_TITLES, type AlertAdmin, type AlertRecipients } from "./alerts";

/**
 * The email alerts on the Settings page: for each kind of notification, the admins emailed about it in the
 * daily alert email. They save together, apart from the rest of the page, because they change things for
 * every admin. Design: #77's Settings screen.
 */
export function AlertSettings({ initial, admins }: { initial: AlertRecipients; admins: AlertAdmin[] }) {
  const { toast } = useToast();
  const [saved, setSaved] = React.useState(initial);
  const [draft, setDraft] = React.useState(initial);
  const [error, setError] = React.useState<string>();
  const [pending, startTransition] = React.useTransition();
  const dirty = ALERTS.some((a) => draft[a.key].join() !== saved[a.key].join());

  // Alerts go to people already on the Admins page, so the choices are their emails; nothing else can be typed.
  const options = admins.map((a) => ({ value: a.id, label: a.email, hint: a.name ?? undefined }));
  const emailOf = (id: string) => admins.find((a) => a.id === id)?.email ?? "a removed admin";

  const save = () => {
    // A second click while saving does nothing (the button stays enabled: no disabled state without a reason).
    if (pending) return;
    const changed = Object.fromEntries(
      ALERTS.filter((a) => draft[a.key].join() !== saved[a.key].join()).map((a) => [a.key, draft[a.key]]),
    );
    startTransition(async () => {
      const result = await saveAlerts(changed);
      if (!result.ok) return setError(result.message);
      setError(undefined);
      toast(describeChanges(saved, draft, emailOf));
      setSaved(draft);
    });
  };

  return (
    <>
      {ALERT_GROUPS.map((g, i) => {
        // The first alerts section keeps the "alerts" anchor, which the notifications panel links to.
        const id = i === 0 ? "alerts" : `alerts-${g.toLowerCase()}`;
        return (
          <Section key={g} aria-labelledby={id}>
            <SectionTitle id={id}>{ALERT_GROUP_TITLES[g]}</SectionTitle>
            {ALERTS.filter((a) => a.group === g).map((a) => (
              <Row key={a.key}>
                <RowLabel>{a.label}</RowLabel>
                <Cell>
                  <Field label={`Admins to email when ${a.when}`}>
                    {(props) => (
                      <TagCombobox
                        {...props}
                        options={options}
                        value={draft[a.key]}
                        onValueChange={(next) => {
                          setDraft((d) => ({ ...d, [a.key]: next }));
                          setError(undefined);
                        }}
                        placeholder="Off"
                      />
                    )}
                  </Field>
                </Cell>
              </Row>
            ))}
          </Section>
        );
      })}
      {(dirty || error) && (
        <Actions>
          {error && (
            <FormError role="alert">
              <Icon icon={CircleAlert} size={16} />
              {error}
            </FormError>
          )}
          {dirty && (
            <Button type="button" onClick={save} aria-busy={pending || undefined}>
              Save alerts for all admins
            </Button>
          )}
        </Actions>
      )}
    </>
  );
}

/** Plain sentences about what now happens, so a rare visitor knows what the change means. (From the design.) */
function describeChanges(
  before: AlertRecipients,
  after: AlertRecipients,
  emailOf: (id: string) => string,
): { title: string; description?: string } {
  const lines = ALERTS.filter((a) => before[a.key].join() !== after[a.key].join()).map((a) => {
    const now = after[a.key].map(emailOf);
    return {
      name: `${a.label} alert`,
      text: now.length ? `We'll email ${list(now)} when ${a.when}.` : `No one will be emailed when ${a.when}.`,
    };
  });
  if (lines.length === 1) return { title: lines[0].text };
  return { title: `${lines.length} alerts saved`, description: lines.map((l) => l.name).join(", ") + "." };
}

function list(items: string[]) {
  if (items.length <= 2) return items.join(" and ");
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

const Actions = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: var(--space-2);
  margin-top: calc(-1 * var(--space-5));
`;
