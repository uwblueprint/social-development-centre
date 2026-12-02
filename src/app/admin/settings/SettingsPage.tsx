"use client";

import * as React from "react";
import { unstable_rethrow, useRouter } from "next/navigation";
import { styled } from "next-yak";
import { Check, Copy } from "lucide-react";
import { ListPage, ListPageHeader } from "@/components/patterns/ListPage";
import { ThemeChoice } from "@/components/patterns/ThemeSwitcher";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogActions,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/AlertDialog";
import { Button } from "@/components/ui/Button";
import { DisabledReason } from "@/components/ui/DisabledReason";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/Input";
import { TagCombobox } from "@/components/ui/TagCombobox";
import { LazyFooterEditor as FooterEditor } from "@/features/email-footer/LazyFooterEditor";
import { footerProblem, referText, withReferText } from "@/features/email-footer/doc";
import { ReferLinkContext, type ReferLink } from "@/features/email-footer/ReferLinkEditor";
import { Toast, ToastAction, ToastTitle, useToast } from "@/components/ui/Toast";
import { Tooltip } from "@/components/ui/Tooltip";
import { ADMINS, ALERTS, ALERT_GROUPS, ALERT_GROUP_TITLES, LOGIN_EMAIL, SEED, isEmail, splitName, type Settings } from "./data";
import { HintedRow } from "./HintedRow";
import { Cell, Column, ControlLine, Row, RowLabel, Section, SectionTitle, Sections } from "./parts";
import { settingTargetId } from "@/features/search/targets";
import { deleteAccount, updateName } from "@/features/account/actions";
import { saveEmailFooter } from "@/features/email-footer/actions";
import { saveAlerts } from "@/features/notifications/alertActions";
import { saveReplyTo } from "@/features/reply-to/actions";
import { BSF_SUPPORT_EMAIL } from "@/lib/contact";
import { ALERTS as SENT_ALERTS, type AlertAdmin, type AlertRecipients } from "@/features/notifications/alerts";
import { DEMO_DATA } from "@/lib/demoData";
import { setDeveloperMode, useDeveloperMode } from "@/lib/developerMode";
import { Switch } from "@/components/ui/Switch";

/* For rows whose control is shorter than a field (a button): centre it on the label, which is as tall as a field. */
const ButtonRow = styled(Row)`
  align-items: center;
`;

/* The button on the right, its right edge on the fields' right edge. */
const EndAligned = styled.div`
  display: flex;
  justify-content: flex-end;
`;

/*
 * A value you can't change: the same outline as a field, so it lines up with them, but a light fill and the
 * not-allowed cursor so it reads as uneditable (owner). Its text starts on the fields' text column.
 */
const ReadOnlyValue = styled.div`
  display: flex;
  align-items: center;
  min-height: var(--control-height);
  padding-inline: var(--space-3);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  font-size: var(--text-sm);
  line-height: var(--leading-ui);
  color: var(--color-text);
  overflow-wrap: anywhere;
  cursor: not-allowed;
`;

/* A read-only field you click to copy. Its status (a copy icon, or a check and "Copied") sits at the right edge. */
const CopyField = styled.div`
  position: relative;

  & input {
    padding-right: calc(var(--space-8) + var(--space-3));
    cursor: pointer;
  }
`;

const CopyStatus = styled.span`
  position: absolute;
  top: 50%;
  right: var(--space-3);
  display: flex;
  align-items: center;
  gap: var(--space-1);
  transform: translateY(-50%);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
  pointer-events: none;
`;

/** Typed to confirm deleting your account (owner's words). Case and surrounding spaces don't matter. */
const CONFIRM_PHRASE = "I acknowledge";

/** On hover or focus of each alerts heading: who these emails go to. */
const ALERTS_TIP = "Emails to admins, not members, when one of these happens.";

/* An alerts heading you can hover or focus for the tooltip; it looks like the heading it is. */
const TitleHint = styled.span`
  border-radius: var(--radius-sm);
  cursor: default;

  &:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
  }
`;

/** How long the support field says "Copied" before it goes back. */
const COPIED_MS = 3500;

type Errors = Partial<Record<"name" | "replyTo" | "footer", string>>;

/* Alerts go to people already on the Admins page, so the choices are their emails; nothing else can be typed. */
function adminOptions(admins: { name: string | null; email: string }[]) {
  return admins.map((a) => ({ value: a.email, label: a.email, hint: a.name ?? undefined }));
}

/*
 * Real data shows only the alerts the backend sends (src/features/notifications/alerts.ts): nothing writes
 * tier changes yet, so that row stays on demo data.
 */
const SENT_KEYS = new Set(SENT_ALERTS.map((a) => a.key));
const VISIBLE_ALERTS = DEMO_DATA ? ALERTS : ALERTS.filter((a) => SENT_KEYS.has(a.key));

/** The backend keeps admin ids; the page shows their emails. */
function alertsByEmail(recipients: AlertRecipients, admins: AlertAdmin[]): Settings["alerts"] {
  const email = new Map(admins.map((a) => [a.id, a.email]));
  return Object.fromEntries(
    ALERTS.map((a) => [a.key, (recipients[a.key] ?? []).flatMap((id) => email.get(id) ?? [])]),
  ) as Settings["alerts"];
}

/** A server action that redirects (an expired session, deleting your account) rejects; let Next.js finish it. */
function keepRedirects(error: unknown): null {
  unstable_rethrow(error);
  return null;
}

const REPLY_TO_INVALID = "Enter an email address like name@example.org.";

function validate(s: Settings, saved: Settings, replyToShown: boolean): Errors {
  const e: Errors = {};
  // A saved name can be empty or one word; it's only checked when it changed, so other settings still save.
  if (s.name.trim() !== saved.name.trim() && !s.name.trim()) e.name = "Enter your name.";
  if (replyToShown && !isEmail(s.replyTo)) e.replyTo = REPLY_TO_INVALID;
  const footer = footerProblem(s.footer);
  if (footer) e.footer = footer;
  return e;
}

/** Plain sentences about what now happens, so a rare visitor knows what the change means. */
function describeChanges(before: Settings, after: Settings): { title: string; description?: string } {
  const lines: { name: string; text: string }[] = [];
  if (before.name.trim() !== after.name.trim()) {
    lines.push({
      name: "Your name",
      text: `Your name is now ${after.name.trim().split(/\s+/).join(" ")}.`,
    });
  }
  if (before.replyTo !== after.replyTo)
    lines.push({
      name: "Reply-to address",
      text: `Replies to member emails now go to ${after.replyTo}.`,
    });
  if (JSON.stringify(before.footer) !== JSON.stringify(after.footer))
    lines.push({
      name: "Email footer",
      text: "Every email from SDC now ends with the new footer, including ones waiting to send.",
    });
  for (const a of ALERTS) {
    const now = after.alerts[a.key];
    if (before.alerts[a.key].join() === now.join()) continue;
    lines.push({
      name: `${a.label} alert`,
      text: now.length ? `We'll email ${list(now)} when ${a.when}.` : `No one will be emailed when ${a.when}.`,
    });
  }
  if (lines.length === 1) return { title: lines[0].text };
  return {
    title: `${lines.length} settings saved`,
    description: lines.map((l) => l.name).join(", ") + ".",
  };
}

function list(items: string[]) {
  if (items.length <= 2) return items.join(" and ");
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

/** What the server page loads when demo data is off. */
export interface SettingsInitial {
  name: string;
  email: string;
  footer: Settings["footer"];
  onlyAdmin: boolean;
  /** Where replies go now (REPLY_TO when nothing is saved); null when it couldn't be read, which hides the row. */
  replyTo: string | null;
  /** Who's emailed for each alert (admin ids), and the admins who can be. */
  alerts: { recipients: AlertRecipients; admins: AlertAdmin[] };
}

function SettingsScreen({ onlyAdmin, initial }: { onlyAdmin: boolean; initial?: SettingsInitial }) {
  const router = useRouter();
  const { toast } = useToast();
  const developer = useDeveloperMode();
  const loginEmail = initial?.email ?? LOGIN_EMAIL;
  // Shown only once the saved address is known: saving over it from a default would replace the real one.
  const replyToShown = !initial || initial.replyTo !== null;
  const start = React.useMemo<Settings>(() => {
    const base = initial
      ? {
          ...SEED,
          name: initial.name,
          replyTo: initial.replyTo ?? SEED.replyTo,
          footer: initial.footer,
          alerts: alertsByEmail(initial.alerts.recipients, initial.alerts.admins),
        }
      : SEED;
    // The refer link's words written onto it, so a footer that has none yet doesn't count as changed.
    return { ...base, footer: withReferText(base.footer, referText(base.footer)) };
  }, [initial]);
  const [saved, setSaved] = React.useState<Settings>(start);
  // Edits live here until Save.
  const [draft, setDraft] = React.useState<Settings>(start);
  // The refer link's words are kept here, not in the editor (#99): its tag's popover saves them straight away, for
  // every email, and Save always sends them with the rest of the footer.
  const [referWords, setReferWords] = React.useState(() => referText(start.footer));
  const current = React.useMemo<Settings>(() => ({ ...draft, footer: withReferText(draft.footer, referWords) }), [draft, referWords]);
  const [saving, setSaving] = React.useState(false);
  const options = React.useMemo(() => adminOptions(initial?.alerts.admins ?? ADMINS), [initial]);
  const [, startDelete] = React.useTransition();
  const [errors, setErrors] = React.useState<Errors>({});
  // The Copy button shows a check and "Copied" for a few seconds, then goes back.
  const [copied, setCopied] = React.useState(false);
  // Deleting your account asks you to type the phrase first, so it can't happen by a stray click.
  const [confirmText, setConfirmText] = React.useState("");
  const confirmed = confirmText.trim().toLowerCase() === CONFIRM_PHRASE.toLowerCase();
  React.useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);
  // Only says "Copied" once it really is; a blocked clipboard says how to get it instead.
  const copySupport = () =>
    Promise.resolve(navigator.clipboard?.writeText(BSF_SUPPORT_EMAIL) ?? Promise.reject())
      .then(() => setCopied(true))
      .catch(() => toast({ title: "Couldn’t copy. Select the address and copy it yourself." }));

  const dirty = JSON.stringify(saved) !== JSON.stringify(current);
  // Your name is yours; a reply-to, the footer or an alert changes things for every admin.
  const sharedChanged =
    draft.replyTo !== saved.replyTo ||
    JSON.stringify(current.footer) !== JSON.stringify(saved.footer) ||
    JSON.stringify(draft.alerts) !== JSON.stringify(saved.alerts);

  const saveLabel = sharedChanged ? "Save for all admins" : "Save";

  const save = async () => {
    if (saving) return;
    const found = validate(current, saved, replyToShown);
    setErrors(found);
    if (Object.values(found).some(Boolean)) {
      // The toast can be far from the problem: take them to the first field that needs fixing.
      requestAnimationFrame(() => {
        const first = document.querySelector<HTMLElement>('form [aria-invalid="true"]');
        first?.scrollIntoView({ block: "center" });
        first?.focus();
      });
      return;
    }
    if (DEMO_DATA) {
      toast(describeChanges(saved, current));
      setSaved(current);
      return;
    }

    // Real data: each changed part saves on its own. Whatever fails stays in the draft, so nothing shows as saved that wasn't.
    setSaving(true);
    let after = saved;
    const failed: string[] = [];
    try {
      if (draft.name.trim() !== saved.name.trim()) {
        const parts = splitName(draft.name);
        const form = new FormData();
        form.set("firstName", parts?.firstName ?? draft.name.trim());
        form.set("lastName", parts?.lastName ?? "");
        const result = await updateName({ status: "idle" }, form).catch(keepRedirects);
        const nameError = result?.fieldErrors?.firstName ?? result?.fieldErrors?.lastName;
        if (result?.status === "success") after = { ...after, name: draft.name.trim() };
        else if (nameError) setErrors((prev) => ({ ...prev, name: nameError }));
        else failed.push(result?.message ?? "We couldn’t save your name. Try again.");
      }
      if (replyToShown && draft.replyTo !== saved.replyTo) {
        const typed = draft.replyTo;
        const result = await saveReplyTo(typed).catch(keepRedirects);
        if (result?.ok) {
          after = { ...after, replyTo: result.replyTo };
          setDraft((d) => (d.replyTo === typed ? { ...d, replyTo: result.replyTo } : d));
        } else if (result?.invalid) setErrors((prev) => ({ ...prev, replyTo: REPLY_TO_INVALID }));
        else failed.push("Something went wrong. Try again.");
      }
      if (JSON.stringify(current.footer) !== JSON.stringify(saved.footer)) {
        const result = await saveEmailFooter(current.footer).catch(keepRedirects);
        if (result?.ok) after = { ...after, footer: current.footer };
        else failed.push(result && !result.ok ? result.message : "We couldn’t save the footer. Try again.");
      }
      const changedAlerts = VISIBLE_ALERTS.filter((a) => draft.alerts[a.key].join() !== saved.alerts[a.key].join());
      if (changedAlerts.length && initial) {
        const id = new Map(initial.alerts.admins.map((a) => [a.email, a.id]));
        const recipients = Object.fromEntries(
          changedAlerts.map((a) => [a.key, draft.alerts[a.key].flatMap((email) => id.get(email) ?? [])]),
        );
        const result = await saveAlerts(recipients).catch(keepRedirects);
        if (result?.ok) after = { ...after, alerts: draft.alerts };
        else failed.push(result && !result.ok ? result.message : "We couldn’t save the alerts. Try again.");
      }
    } finally {
      setSaving(false);
    }
    if (after !== saved) {
      toast(describeChanges(saved, after));
      setSaved(after);
    }
    if (failed.length) toast({ title: failed[0], description: failed.slice(1).join(" ") || undefined });
  };

  // New words from the refer tag change only the words, in the saved footer: other unsaved edits stay a draft.
  const referLink: ReferLink = {
    text: referWords,
    save: async (words) => {
      const next = withReferText(saved.footer, words);
      if (!DEMO_DATA) {
        const result = await saveEmailFooter(next).catch(keepRedirects);
        if (!result?.ok) return result?.message ?? "We couldn’t save the footer. Try again.";
      }
      setSaved((s) => ({ ...s, footer: next }));
      setReferWords(words);
      toast({ title: `Every member email now says “${words}” in the footer.` });
      return undefined;
    },
  };

  // Real: ends your admin access, signs you out and redirects to the goodbye screen. It only returns when it failed.
  const deleteMyAccount = () => {
    if (DEMO_DATA) {
      router.push("/goodbye");
      return;
    }
    startDelete(async () => {
      const result = await deleteAccount().catch(keepRedirects);
      toast({ title: result?.message ?? "We couldn’t delete your account. Try again." });
    });
  };

  return (
    <ListPage>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Column>
          <ListPageHeader title="Settings" />
          <Sections>
            {ALERT_GROUPS.map((g, i) => {
              // The first alerts section keeps the "alerts" anchor, which the notifications panel's settings link opens.
              const id = i === 0 ? "alerts" : `alerts-${g.toLowerCase()}`;
              return (
                <Section key={g} aria-labelledby={id}>
                  <SectionTitle id={id}>
                    <Tooltip content={ALERTS_TIP} side="right" delayDuration={600}>
                      <TitleHint tabIndex={0}>{ALERT_GROUP_TITLES[g]}</TitleHint>
                    </Tooltip>
                  </SectionTitle>
                  {VISIBLE_ALERTS.filter((a) => a.group === g).map((a) => (
                    <Row key={a.key} id={settingTargetId(`alert-${a.key}`)}>
                      <RowLabel>{a.label}</RowLabel>
                      <Cell>
                        <Field label={`Admins to email when ${a.when}`}>
                          {(props) => (
                            <TagCombobox
                              {...props}
                              options={options}
                              value={draft.alerts[a.key]}
                              onValueChange={(next) =>
                                setDraft((d) => ({
                                  ...d,
                                  alerts: { ...d.alerts, [a.key]: next },
                                }))
                              }
                              placeholder="Add an admin"
                            />
                          )}
                        </Field>
                      </Cell>
                    </Row>
                  ))}
                </Section>
              );
            })}

            <Section aria-labelledby="sending">
              <SectionTitle id="sending">Email sending</SectionTitle>
              {replyToShown && (
                <HintedRow
                  id={settingTargetId("reply-to")}
                  label="Reply-to address"
                  hint="When a member replies to an email from SDC, the reply comes here."
                >
                  <Field label="Reply-to address" error={errors.replyTo}>
                    {(props) => (
                      <Input
                        {...props}
                        type="email"
                        value={draft.replyTo}
                        onChange={(e) => {
                          setDraft((d) => ({ ...d, replyTo: e.target.value }));
                          setErrors((x) => ({ ...x, replyTo: undefined }));
                        }}
                      />
                    )}
                  </Field>
                </HintedRow>
              )}
              <HintedRow id={settingTargetId("footer")} label="Email footer" hint="Ends every email members get from SDC, including ones waiting to send.">
                <ReferLinkContext.Provider value={referLink}>
                  <Field label="Email footer" error={errors.footer}>
                    {(props) => (
                      <FooterEditor
                        {...props}
                        aria-label="Email footer"
                        initial={start.footer}
                        onChange={(footer) => {
                          setDraft((d) => ({ ...d, footer }));
                          setErrors((x) => ({ ...x, footer: undefined }));
                        }}
                      />
                    )}
                  </Field>
                </ReferLinkContext.Provider>
              </HintedRow>
            </Section>

            <Section aria-labelledby="account">
              <SectionTitle id="account">Account</SectionTitle>
              <Row id={settingTargetId("name")}>
                <RowLabel>Your name</RowLabel>
                <Cell>
                  <Field label="Your name" error={errors.name}>
                    {(props) => (
                      <Input
                        {...props}
                        autoComplete="name"
                        value={draft.name}
                        onChange={(e) => {
                          setDraft((d) => ({ ...d, name: e.target.value }));
                          setErrors((x) => ({ ...x, name: undefined }));
                        }}
                      />
                    )}
                  </Field>
                </Cell>
              </Row>
              <Row id={settingTargetId("email")}>
                <RowLabel>Your email</RowLabel>
                <ReadOnlyValue>{loginEmail}</ReadOnlyValue>
              </Row>
              <Row id={settingTargetId("theme")}>
                <RowLabel>Theme</RowLabel>
                <Cell>
                  <Field label="Theme">{(props) => <ThemeChoice {...props} />}</Field>
                </Cell>
              </Row>
              {/* A preference of this browser, saved at once like Theme (not by Save). Review tool: removed before launch. */}
              <HintedRow id={settingTargetId("developer-mode")} label="Developer mode" hint="Shows comments, the State lab, DialKit and the developer reference in Documentation.">
                <Field label="Developer mode">
                  {(props) => (
                    <ControlLine>
                      <Switch {...props} checked={developer} onCheckedChange={setDeveloperMode} />
                    </ControlLine>
                  )}
                </Field>
              </HintedRow>
              <Row id={settingTargetId("support")}>
                <RowLabel>Support</RowLabel>
                <Cell>
                  <Field label="Support email, press Enter to copy it">
                    {(props) => (
                      <CopyField>
                        <Input
                          {...props}
                          type="email"
                          value={BSF_SUPPORT_EMAIL}
                          readOnly
                          onClick={copySupport}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              copySupport();
                            }
                          }}
                        />
                        <CopyStatus aria-live="polite">
                          <Icon icon={copied ? Check : Copy} size={16} />
                          {copied && "Copied"}
                        </CopyStatus>
                      </CopyField>
                    )}
                  </Field>
                </Cell>
              </Row>
              <ButtonRow id={settingTargetId("delete-account")}>
                <RowLabel>Delete account</RowLabel>
                <EndAligned>
                  <AlertDialog onOpenChange={(open) => !open && setConfirmText("")}>
                    {onlyAdmin ? (
                      // The reason is the existing rule from docs/decisions/admins.md (decision 2).
                      <DisabledReason reason="You're the only admin. Add another admin before you leave.">
                        <Button type="button" $variant="danger" disabled>
                          Delete
                        </Button>
                      </DisabledReason>
                    ) : (
                      <AlertDialogTrigger asChild>
                        <Button type="button" $variant="danger">
                          Delete
                        </Button>
                      </AlertDialogTrigger>
                    )}
                    <AlertDialogContent>
                      <AlertDialogTitle>Delete your account?</AlertDialogTitle>
                      <AlertDialogDescription>
                        You won&rsquo;t be able to log in anymore. Another admin can invite you back.
                      </AlertDialogDescription>
                      <Field label={`Type “${CONFIRM_PHRASE}” to confirm`}>
                        {(props) => (
                          <Input
                            {...props}
                            autoComplete="off"
                            placeholder={CONFIRM_PHRASE}
                            value={confirmText}
                            onChange={(e) => setConfirmText(e.target.value)}
                          />
                        )}
                      </Field>
                      <AlertDialogActions>
                        <AlertDialogCancel asChild>
                          <Button type="button" $variant="secondary">
                            Cancel
                          </Button>
                        </AlertDialogCancel>
                        {confirmed ? (
                          <AlertDialogAction asChild>
                            <Button type="button" $variant="danger" onClick={deleteMyAccount}>
                              Delete account
                            </Button>
                          </AlertDialogAction>
                        ) : (
                          <DisabledReason reason={`Type “${CONFIRM_PHRASE}” to confirm.`}>
                            <Button type="button" $variant="danger" disabled>
                              Delete account
                            </Button>
                          </DisabledReason>
                        )}
                      </AlertDialogActions>
                    </AlertDialogContent>
                  </AlertDialog>
                </EndAligned>
              </ButtonRow>
            </Section>
          </Sections>
        </Column>
      </form>
      {/* Wherever they are on the page, unsaved changes and Save stay in view until saved (owner). */}
      <Toast persistent open={dirty} onOpenChange={() => {}}>
        <ToastTitle>You have unsaved changes</ToastTitle>
        <ToastAction altText={saveLabel} onClick={() => void save()}>
          {saveLabel}
        </ToastAction>
      </Toast>
    </ListPage>
  );
}

/** Toasts come from the design shell's provider. */
export function SettingsPage({ onlyAdmin = false, initial }: { onlyAdmin?: boolean; initial?: SettingsInitial }) {
  return <SettingsScreen onlyAdmin={initial ? initial.onlyAdmin : onlyAdmin} initial={initial} />;
}
