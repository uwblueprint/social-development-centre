"use client";

import * as React from "react";
import { styled } from "next-yak";
import { Button, CancelButton } from "@/components/ui/Button";
import { DatePicker } from "@/components/ui/DatePicker";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import {
  AlertDialog,
  AlertDialogActions,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/AlertDialog";
import { BellOff, CreditCard, Mail, MailX, Pencil, Plus, Trash2, UserX, type LucideIcon } from "lucide-react";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/RadioGroup";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { NO_TIER, TODAY, fullName, methodLabel, parseAmount, type Member, type PaymentMethod, type TagColor, type TierRef } from "./data";
import { validEmail } from "./csv";
import { TagPicker } from "./TagPicker";
import { sortTagNames } from "@/lib/sortTags";
import { useStateLab } from "@/app/design/_state-lab/useStateLab";
import { PAYPAL_TIER_REASON } from "@/features/payments/editRules";
import {
  BusyButton,
  DIALOG_NOT_APPLICABLE,
  LONG_EMAIL,
  LONG_NAME,
  LONG_NOTE,
  Lock,
  NO_CONFLICT,
  NO_ITEMS,
  SubmitActions,
  SubmitNote,
  useSubmit,
  useWhenOn,
} from "./DialogStates";
import { InlineAlert } from "./SheetStates";

/* ---------- shared layout ---------- */

/* The kit title already sets 16px to the body. */
const Form = styled.form`
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
`;

const Row = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-4);

  @media (max-width: 480px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

const Stack = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
`;

/* Plain radio buttons, flush with the other fields: a circle and its label, no row padding or hover box. */
const Radios = styled(RadioGroup)`
  gap: var(--space-2);
`;

const RadioRow = styled.div`
  display: flex;
  align-items: center;
  gap: var(--space-2);

  & > label {
    margin-bottom: 0;
  }
`;

function PlainRadio({ value, label }: { value: string; label: string }) {
  const id = React.useId();
  return (
    <RadioRow>
      <RadioGroupItem id={id} value={value} />
      <Label htmlFor={id}>{label}</Label>
    </RadioRow>
  );
}

/* Keeps a dialog the same size while its toggle switches: hidden fields keep their space. */
/* An admin records e-transfer, cash and cheque only: online payments come from PayPal (docs/product/payment-edit-states.md). */
const methodOptions = (["etransfer", "cash", "cheque"] as const).map((k) => ({ value: k, label: methodLabel[k] }));

/** The Tier select's choices: "No tier" first (prospects, people added by hand), then the tiers in their order. */
const NONE = "none";
const tierOptions = (tiers: TierRef[]) => [{ value: NONE, label: NO_TIER }, ...tiers.map((t) => ({ value: t.id, label: t.name }))];
/** True for someone paying through PayPal: still a member with a subscription PayPal can bill (on demo data, their latest payment was online). The server enforces the same rule. */
export function paysThroughPayPal(m: Member): boolean {
  if (m.cancelledAt) return false;
  if (m.payPalLive !== undefined) return m.payPalLive;
  const latest = m.payments.reduce<Member["payments"][number] | undefined>((a, p) => (!a || p.date > a.date ? p : a), undefined);
  return latest?.method === "online";
}
const tierLock = (paypal: boolean): { disabled: true; disabledReason: string } | { disabled?: false } => (paypal ? { disabled: true, disabledReason: PAYPAL_TIER_REASON } : {});
/** A tier with what it costs a year, so the amount can start from it. */
type PricedTier = TierRef & { price?: number };
const priceOf = (tiers: PricedTier[], id: string) => tiers.find((t) => t.id === id)?.price;

/**
 * The amount after the tier changes: the new tier's yearly price when nothing is typed yet or the amount still equals the
 * old tier's price; otherwise what the admin typed. Clearing the tier (no price) leaves it alone.
 */
function amountForTier(current: string, prevPrice: number | undefined, nextPrice: number | undefined) {
  if (nextPrice === undefined) return current;
  if (!current.trim() || (prevPrice !== undefined && parseAmount(current) === prevPrice)) return String(nextPrice);
  return current;
}

const tierOf = (tiers: TierRef[], id: string): TierRef | undefined => {
  const t = tiers.find((x) => x.id === id);
  return t ? { id: t.id, name: t.name } : undefined;
};

interface DialogBase {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/* ---------- notes ---------- */

/** One running note per member, edited in place. Saving it empty clears it. */
export function NoteDialog({ open, onOpenChange, initial, onSave }: DialogBase & { initial?: string; onSave: (text: string) => void }) {
  const [text, setText] = React.useState(initial ?? "");
  const [serverError, setServerError] = React.useState<string>();
  const lab = useStateLab({ notApplicable: [...DIALOG_NOT_APPLICABLE, ...NO_ITEMS] });
  const sub = useSubmit(lab, {
    message: "Someone else edited this note while you were typing. Their version is “Called on 12 March and confirmed the new address.”",
    useTheirs: () => setText("Called on 12 March and confirmed the new address."),
  });
  useWhenOn(lab.longText, () => setText(LONG_NOTE));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>{initial ? "Edit note" : "Add note"}</DialogTitle>
        <Form
          onSubmit={(e) => {
            e.preventDefault();
            if (sub.busy) return;
            if (lab.validationError) return setServerError("We couldn't accept this note. Shorten it and try again.");
            setServerError(undefined);
            sub.run(() => onSave(text.trim()));
          }}
        >
          <Lock disabled={sub.busy}>
            <Field label="Note" error={serverError}>
              {(props) => (
                <Textarea
                  {...props}
                  rows={10}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                />
              )}
            </Field>
          </Lock>
          <SubmitNote submit={sub} />
          <SubmitActions submit={initial ? "Save note" : "Add note"} icon={initial ? Pencil : Plus} state={sub} />
        </Form>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- payments ---------- */

/**
 * The dialog is taken off the page when it closes rather than animating shut, so focus would land on the page itself.
 * This puts it back on whatever opened the dialog (Record payment, or the payment's pencil).
 */
function useReturnFocus() {
  const [opener] = React.useState(() => (typeof document === "undefined" ? null : (document.activeElement as HTMLElement | null)));
  React.useEffect(
    () => () => {
      window.setTimeout(() => {
        if (opener?.isConnected && (document.activeElement === document.body || document.activeElement === null)) opener.focus();
      }, 0);
    },
    [opener],
  );
}

export interface PaymentDraft {
  amount: number;
  date: string;
  method: PaymentMethod;
  note: string;
  /** A gifted membership, paid into the pot for free memberships. */
  gift?: boolean;
  /** The tier it pays for; it becomes their tier too. */
  tier?: TierRef;
}

/** What a save that answers later reports back: errors to show on the fields, or a message for the whole form. Nothing means saved. */
export type PaymentSaveResult = { fields?: { amount?: string; date?: string; note?: string }; message?: string } | void;

const AMOUNT_HINT = "Enter an amount, for example 25";
const DATE_HINT = "Choose today or an earlier date";
const NOTE_TOO_LONG = "We couldn't accept this note. Shorten it and try again.";
/** The most an amount can be (the database keeps cents in a 32-bit integer) and the longest note, in characters. */
const MAX_CENTS = 2_147_483_647;
const NOTE_MAX = 2000;
/** The earliest date a payment can have (the server refuses anything before it). */
const FIRST_PAYMENT_DAY = "2000-01-01";

export function PaymentDialog({
  open,
  onOpenChange,
  member,
  initial,
  tiers,
  onSave,
  onDelete,
  gifts = true,
  today = TODAY,
}: DialogBase & {
  member: Member;
  /** Today in Toronto, YYYY-MM-DD: the latest date a payment can have. */
  today?: string;
  initial?: PaymentDraft;
  /** Offer "A gifted membership" under This pays for. Off where gifts have no backend. */
  gifts?: boolean;
  /** The tiers to pick from. Left out where storing a payment's tier has no backend: the field is hidden. */
  tiers?: PricedTier[];
  onSave: (draft: PaymentDraft) => void | Promise<PaymentSaveResult>;
  onDelete?: () => void;
}) {
  const editing = Boolean(initial);
  const paypal = paysThroughPayPal(member);
  const [amount, setAmount] = React.useState(
    initial
      ? String(initial.amount)
      : member.payments[0]
        ? String(member.payments[0].amount)
        : amountForTier("", undefined, tiers && member.tier ? priceOf(tiers, member.tier.id) : undefined),
  );
  const [date, setDate] = React.useState(initial?.date ?? today);
  const [method, setMethod] = React.useState<PaymentMethod>(initial?.method ?? "etransfer");
  const [note, setNote] = React.useState(initial?.note ?? "");
  const [forWhom, setForWhom] = React.useState<"own" | "gift">("own");
  const [tierId, setTierId] = React.useState((initial ? initial.tier?.id : member.tier?.id) ?? NONE);
  const [errors, setErrors] = React.useState<{ amount?: string; date?: string; note?: string }>({});
  const lab = useStateLab({ notApplicable: [...DIALOG_NOT_APPLICABLE, ...NO_ITEMS, ...(editing ? [] : NO_CONFLICT)] });
  const sub = useSubmit(
    lab,
    editing
      ? {
          message: "Another admin changed this payment's amount to 30 while you were editing",
          useTheirs: () => {
            setAmount("30");
            setErrors({});
          },
        }
      : undefined,
  );
  useWhenOn(lab.longText, () => setNote(LONG_NOTE));
  useReturnFocus();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>{editing ? "Edit payment" : "Record payment"}</DialogTitle>
        <Form
          onSubmit={(e) => {
            e.preventDefault();
            if (sub.busy) return;
            const next: typeof errors = {};
            const paid = parseAmount(amount);
            if (paid === null || Math.round(paid * 100) > MAX_CENTS) next.amount = AMOUNT_HINT;
            if (!date || date > today || date < FIRST_PAYMENT_DAY) next.date = DATE_HINT;
            if ([...note.trim()].length > NOTE_MAX) next.note = NOTE_TOO_LONG;
            if (!Object.keys(next).length && lab.validationError) next.amount = "We couldn't accept this amount. Check it and try again.";
            setErrors(next);
            if (Object.keys(next).length) return;
            const draft: PaymentDraft = { amount: paid as number, date, method, note: note.trim(), gift: forWhom === "gift", tier: tiers ? tierOf(tiers, tierId) : undefined };
            const unchanged =
              initial &&
              draft.amount === initial.amount &&
              draft.date === initial.date &&
              draft.method === initial.method &&
              draft.note === initial.note.trim() &&
              (!tiers || (draft.tier?.id ?? NONE) === (initial.tier?.id ?? NONE));
            if (unchanged) return onOpenChange(false);
            sub.runAsync(async () => {
              const result = await onSave(draft);
              if (result?.fields) setErrors(result.fields);
              return result?.message;
            });
          }}
        >
          <Lock disabled={sub.busy}>
          <Row>
            <Field label="Amount" error={errors.amount}>
              {(props) => (
                <Input
                  {...props}
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.target.value);
                    setErrors((x) => ({ ...x, amount: undefined }));
                  }}
                />
              )}
            </Field>
            <Field label="Date" error={errors.date}>
              {(props) => (
                <DatePicker
                  {...props}
                  value={date}
                  min={FIRST_PAYMENT_DAY}
                  max={today}
                  onValueChange={(v) => {
                    setDate(v);
                    setErrors((x) => ({ ...x, date: undefined }));
                  }}
                />
              )}
            </Field>
          </Row>
          {/* A gifted membership goes into the pot, not a tier. */}
          {tiers && !initial?.gift && (
            <Field label="Tier" {...tierLock(paypal)}>
              {(props) => (
                <Select
                  {...props}
                  options={tierOptions(tiers)}
                  value={tierId}
                  onValueChange={(id) => {
                    setAmount((a) => amountForTier(a, priceOf(tiers, tierId), priceOf(tiers, id)));
                    setErrors((x) => ({ ...x, amount: undefined }));
                    setTierId(id);
                  }}
                />
              )}
            </Field>
          )}
          <Stack>
            <Label id="payment-method">Method</Label>
            <Radios value={method} onValueChange={(v) => setMethod(v as PaymentMethod)} aria-labelledby="payment-method">
              {methodOptions.map((o) => (
                <PlainRadio key={o.value} value={o.value} label={o.label} />
              ))}
            </Radios>
          </Stack>
          {!editing && gifts && (
            <Stack>
              <Label id="pays-for">This pays for</Label>
              <Radios value={forWhom} onValueChange={(v) => setForWhom(v as "own" | "gift")} aria-labelledby="pays-for">
                <PlainRadio value="own" label="Their own membership" />
                <PlainRadio value="gift" label="A gifted membership" />
              </Radios>
            </Stack>
          )}
          <Field label="Note" error={errors.note}>
            {(props) => (
              <Input
                {...props}
                value={note}
                onChange={(e) => {
                  setNote(e.target.value);
                  setErrors((x) => ({ ...x, note: undefined }));
                }}
              />
            )}
          </Field>
          </Lock>
          <SubmitNote submit={sub} />
          {editing ? (
            <SubmitActions
              submit="Save changes"
              icon={Pencil}
              state={sub}
              beforeSubmit={
                <Button type="button" $variant="danger-secondary" onClick={sub.busy ? undefined : onDelete}>
                  <Icon icon={Trash2} size={16} />
                  Delete payment
                </Button>
              }
            />
          ) : (
            <SubmitActions submit="Record payment" icon={Plus} state={sub} />
          )}
        </Form>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- people ---------- */

const NAME_MAX = 100;
const EMAIL_MAX = 254;

export interface PersonDraft {
  firstName: string;
  lastName: string;
  email: string;
}

/** What Edit person saves. `tier` is only present when the admin changed it (undefined means "No tier"). */
export type EditPersonDraft = PersonDraft & { tier?: TierRef };

export type PersonSaveResult = { fields?: { firstName?: string; email?: string }; message?: string } | void;

export function EditDetailsDialog({
  open,
  onOpenChange,
  member,
  tiers,
  emailTaken,
  onSave,
}: DialogBase & {
  member: Member;
  /** The tiers to pick from. Left out where storing a tier has no backend: the field is hidden. */
  tiers?: TierRef[];
  emailTaken: (email: string) => boolean;
  onSave: (draft: EditPersonDraft) => void | Promise<PersonSaveResult>;
}) {
  const paypal = paysThroughPayPal(member);
  const [tierId, setTierId] = React.useState(member.tier?.id ?? NONE);
  const [d, setD] = React.useState<PersonDraft>({ firstName: member.firstName, lastName: member.lastName, email: member.email });
  const [errors, setErrors] = React.useState<{ firstName?: string; email?: string }>({});
  const set = (k: keyof PersonDraft) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setD({ ...d, [k]: e.target.value });
    setErrors((x) => ({ ...x, [k]: undefined }));
  };
  const lab = useStateLab({
    notApplicable: [...DIALOG_NOT_APPLICABLE, ...NO_ITEMS],
    actions: [{ id: "duplicate-email", label: "Email already in use", description: "The server says someone else has this email." }],
  });
  const sub = useSubmit(lab, {
    message: "Another admin changed this person's email to updated.contact@example.org while you were editing",
    useTheirs: () => {
      setD((cur) => ({ ...cur, email: "updated.contact@example.org" }));
      setErrors({});
    },
  });
  useWhenOn(lab.longText, () => setD({ firstName: LONG_NAME, lastName: LONG_NAME, email: LONG_EMAIL }));
  useReturnFocus();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>Edit person</DialogTitle>
        <Form
          onSubmit={(e) => {
            e.preventDefault();
            if (sub.busy) return;
            const next: typeof errors = {};
            /* Someone stored with no first name can have the rest fixed: the name is only checked once it's touched. */
            const nameTouched = d.firstName.trim() !== member.firstName.trim() || d.lastName.trim() !== member.lastName.trim();
            if (!d.firstName.trim() && nameTouched) next.firstName = "Enter a first name";
            if (!validEmail(d.email)) next.email = "Enter an email like name@example.com";
            else if (emailTaken(d.email) || lab.is("duplicate-email")) next.email = "Someone else already uses this email";
            else if (lab.validationError) next.email = "We couldn't accept this email. Check it and try again.";
            setErrors(next);
            if (!Object.keys(next).length)
              sub.runAsync(async () => {
                const result = await onSave({
                  ...d,
                  firstName: d.firstName.trim(),
                  lastName: d.lastName.trim(),
                  email: d.email.trim(),
                  ...(tiers && !paypal && tierId !== (member.tier?.id ?? NONE) ? { tier: tierOf(tiers, tierId) } : {}),
                });
                if (result?.fields) setErrors(result.fields);
                return result?.message;
              });
          }}
        >
          <Lock disabled={sub.busy}>
            <Row>
              <Field label="First name" error={errors.firstName}>{(props) => <Input {...props} maxLength={NAME_MAX} value={d.firstName} onChange={set("firstName")} />}</Field>
              <Field label="Last name">{(props) => <Input {...props} maxLength={NAME_MAX} value={d.lastName} onChange={set("lastName")} />}</Field>
            </Row>
            <Field label="Email" error={errors.email}>{(props) => <Input {...props} type="email" maxLength={EMAIL_MAX} value={d.email} onChange={set("email")} />}</Field>
            {tiers && (
              <Field label="Tier" {...tierLock(paypal)}>
                {(props) => <Select {...props} options={tierOptions(tiers)} value={tierId} onValueChange={setTierId} />}
              </Field>
            )}
          </Lock>
          <SubmitNote submit={sub} />
          <SubmitActions submit="Save changes" icon={Pencil} state={sub} />
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export interface NewMemberDraft extends PersonDraft {
  tags: string[];
  /** Blank for a prospect or anyone without one. */
  tier?: TierRef;
  /** A first payment to record, if there is one. */
  amount?: number;
  method: PaymentMethod;
  joinedAt: string;
  joinEmails: boolean;
}

/**
 * Add person: name, email, tags and, where there's a backend for them, a tier and a first payment. Everything but the
 * first name and email is optional, so prospects can be added too. People added here join today and get the join emails.
 */
export function AddMemberDialog({
  open,
  onOpenChange,
  emailTaken,
  allTags,
  tagColors,
  tiers,
  payments = false,
  onSave,
}: DialogBase & {
  emailTaken: (email: string) => boolean;
  allTags: string[];
  tagColors: Record<string, TagColor>;
  /** The tiers to pick from. Left out where storing a tier has no backend: the field is hidden. */
  tiers?: PricedTier[];
  /** Show the first payment (amount and how it was paid). Off where recording a payment has no backend. */
  payments?: boolean;
  onSave: (draft: NewMemberDraft) => void;
}) {
  const [d, setD] = React.useState({ firstName: "", lastName: "", email: "", amount: "" });
  const [tags, setTags] = React.useState<string[]>([]);
  const [tierId, setTierId] = React.useState(NONE);
  const [method, setMethod] = React.useState<PaymentMethod>("etransfer");
  // People added here join today (PM, 24 Nov: no join date field).
  const joinedAt = TODAY;
  // Join emails always go out (PM, 24 Nov: no checkbox); they were on by default.
  const joinEmails = true;
  const [errors, setErrors] = React.useState<{ firstName?: string; email?: string; amount?: string }>({});
  const set = (k: keyof typeof d) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setD({ ...d, [k]: e.target.value });
    setErrors((x) => ({ ...x, [k]: undefined }));
  };
  /*
   * Once saved, the person's panel opens, so focus must not go back to Add person: Radix returns it a tick after the dialog
   * unmounts, by then outside the open panel, which scrolled the page under the panel and fought the panel's focus trap.
   */
  const saved = React.useRef(false);
  const lab = useStateLab({
    notApplicable: [...DIALOG_NOT_APPLICABLE, ...NO_ITEMS, ...NO_CONFLICT],
    actions: [{ id: "duplicate-email", label: "Email already in use", description: "The server says this person is already in the directory." }],
  });
  const sub = useSubmit(lab);
  useWhenOn(lab.longText, () => setD((cur) => ({ ...cur, firstName: LONG_NAME, lastName: LONG_NAME, email: LONG_EMAIL })));
  const tagOptions = React.useMemo(() => sortTagNames(allTags, tagColors), [allTags, tagColors]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onCloseAutoFocus={(event) => {
          if (saved.current) event.preventDefault();
        }}
      >
        <DialogTitle>Add person</DialogTitle>
        <Form
          onSubmit={(e) => {
            e.preventDefault();
            if (sub.busy) return;
            const next: typeof errors = {};
            if (!d.firstName.trim()) next.firstName = "Enter a first name";
            if (!validEmail(d.email)) next.email = "Enter an email like name@example.com";
            else if (emailTaken(d.email) || lab.is("duplicate-email")) next.email = "This person is already added";
            else if (lab.validationError) next.email = "We couldn't accept this email. Check it and try again.";
            /* Blank is fine: not everyone added has paid. */
            const amount = payments && d.amount.trim() ? parseAmount(d.amount) : undefined;
            if (amount === null) next.amount = "Enter an amount, for example 25";
            setErrors(next);
            if (Object.keys(next).length) return;
            sub.run(() => {
              saved.current = true;
              onSave({
                firstName: d.firstName.trim(),
                lastName: d.lastName.trim(),
                email: d.email.trim(),
                tags,
                tier: tiers ? tierOf(tiers, tierId) : undefined,
                amount: amount ?? undefined,
                method,
                joinedAt,
                joinEmails,
              });
            });
          }}
        >
          <Lock disabled={sub.busy}>
            <Row>
              <Field label="First name" error={errors.firstName}>{(props) => <Input {...props} value={d.firstName} onChange={set("firstName")} />}</Field>
              <Field label="Last name">{(props) => <Input {...props} value={d.lastName} onChange={set("lastName")} />}</Field>
            </Row>
            <Field label="Email" error={errors.email}>{(props) => <Input {...props} type="email" value={d.email} onChange={set("email")} />}</Field>
            <Field label="Tags">
              {(props) => (
                <TagPicker
                  id={props.id}
                  aria-describedby={props["aria-describedby"]}
                  value={tags}
                  options={tagOptions}
                  colors={tagColors}
                  onValueChange={setTags}
                  createLabel={(q) => `Create “${q}”`}
                />
              )}
            </Field>
            {tiers && (
              <Field label="Tier">
                {(props) => (
                  <Select
                    {...props}
                    options={tierOptions(tiers)}
                    value={tierId}
                    onValueChange={(id) => {
                      setD((cur) => ({ ...cur, amount: amountForTier(cur.amount, priceOf(tiers, tierId), priceOf(tiers, id)) }));
                      setTierId(id);
                    }}
                  />
                )}
              </Field>
            )}
            {payments && (
              <Row>
                <Field label="First payment" error={errors.amount}>
                  {(props) => <Input {...props} inputMode="decimal" value={d.amount} onChange={set("amount")} />}
                </Field>
                <Field label="Paid by">
                  {(props) => <Select {...props} options={methodOptions} value={method} onValueChange={(v) => setMethod(v as PaymentMethod)} />}
                </Field>
              </Row>
            )}
          </Lock>
          <SubmitNote submit={sub} />
          <SubmitActions submit="Add person" icon={Plus} state={sub} />
        </Form>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- confirmations ---------- */

const WrapTitle = styled(AlertDialogTitle)`
  overflow-wrap: anywhere;
`;

const WrapDescription = styled(AlertDialogDescription)`
  overflow-wrap: anywhere;
`;

const Gap = styled.div`
  margin-top: var(--space-4);
`;

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirm,
  icon = Trash2,
  onConfirm,
}: DialogBase & {
  title: string;
  description: string;
  confirm: string;
  /** The icon of the button that asked for this; every Delete confirm carries Trash2. */
  icon?: LucideIcon;
  onConfirm: () => void;
}) {
  const lab = useStateLab({ notApplicable: [...DIALOG_NOT_APPLICABLE, ...NO_ITEMS, ...NO_CONFLICT, "validationError"] });
  const sub = useSubmit(lab);
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent
        onOpenAutoFocus={(event) => {
          // Focus the dialog itself, not a button: nothing looks pre-chosen and Enter can't delete by accident.
          // Tab reaches Cancel first; Escape closes.
          event.preventDefault();
          (event.currentTarget as HTMLElement).focus();
        }}
      >
        <WrapTitle>{title}</WrapTitle>
        <WrapDescription>{lab.longText ? `${description} (${LONG_EMAIL})` : description}</WrapDescription>
        {sub.phase === "error" && (
          <Gap>
            <SubmitNote submit={sub} />
          </Gap>
        )}
        <AlertDialogActions>
          <AlertDialogCancel asChild>
            <CancelButton />
          </AlertDialogCancel>
          <BusyButton type="button" $variant="danger" icon={icon} busy={sub.busy} onClick={() => sub.run(onConfirm)}>
            {confirm}
          </BusyButton>
        </AlertDialogActions>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/* ---------- deleting people ---------- */

/**
 * Someone PayPal is billing (real data: a live subscription that isn't a checkout nobody finished; demo data: any
 * payment), and not cancelled. Deleting or cancelling them stops those payments for good. Paying by hand doesn't count:
 * nothing stops.
 */
export const isPaying = (m: Member) => !m.cancelledAt && (m.payPalLive ?? m.payments.length > 0);

/* The words typed to delete anyone. Compared without case or outer spaces. */
const ACK = "I understand";

const Consequences = styled.ul`
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin: var(--space-3) 0 0;
  padding: 0;
  list-style: none;
  font-size: var(--text-sm);
  line-height: var(--leading-body);
  color: var(--color-text-muted);

  & > li {
    display: flex;
    align-items: flex-start;
    gap: var(--space-2);
  }
  & > li > svg {
    flex: none;
    margin-top: calc((1lh - 16px) / 2);
  }
`;

const DeleteBody = styled.form`
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  margin-top: var(--space-4);
`;

/* "Abdi Kalinowski, Abdi Sahota and 4 more": up to three names, enough to recognise the group. */
function listOf(list: Member[]) {
  const shown = list.slice(0, 3).map(fullName);
  const rest = list.length - shown.length;
  if (rest > 0) return `${shown.join(", ")} and ${rest} more`;
  return shown.length > 1 ? `${shown.slice(0, -1).join(", ")} and ${shown[shown.length - 1]}` : shown[0];
}

/** Who of `people` pays: "Priya Shah pays", "Both pay", "All 4 pay", "Priya Shah and Abdi Sahota pay". */
function whoPays(people: Member[], paying: Member[]) {
  if (people.length === 1) return `${fullName(people[0])} pays`;
  if (paying.length === people.length) return paying.length === 2 ? "Both pay" : `All ${paying.length} pay`;
  return `${listOf(paying)} ${paying.length === 1 ? "pays" : "pay"}`;
}

/**
 * Deleting people says what else happens: their tags, notes and activity go, their emails stop and nobody tells them.
 * Their payments stay in Payments, from a deleted person. The delete always needs "I understand" typed. When anyone being
 * deleted is billed by PayPal, a warning also names them: their payments stop for good (no Undo).
 */
export function DeletePeopleDialog({
  open,
  onOpenChange,
  people,
  onConfirm,
}: DialogBase & { people: Member[]; onConfirm: () => void }) {
  const lab = useStateLab({ notApplicable: [...DIALOG_NOT_APPLICABLE, ...NO_ITEMS, ...NO_CONFLICT] });
  const sub = useSubmit(lab);
  const [typed, setTyped] = React.useState("");
  const [missed, setMissed] = React.useState(false);
  const one = people.length === 1;
  const paying = people.filter(isPaying);
  const acked = typed.trim().toLowerCase() === ACK.toLowerCase();
  const payingText = `${whoPays(people, paying)} for a membership. Their payments will be cancelled for good, so you won't receive any more from them.`;

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent
        onOpenAutoFocus={(event) => {
          // The dialog itself takes focus, not a button, so nothing looks pre-chosen. Tab reaches the first control.
          event.preventDefault();
          (event.currentTarget as HTMLElement).focus();
        }}
      >
        <WrapTitle>{one ? `Delete ${fullName(people[0])}?` : `Delete ${people.length} people?`}</WrapTitle>
        <WrapDescription>
          {one
            ? "Their tags, notes and activity will be deleted. Their payments stay in Payments, from a deleted person."
            : `${listOf(people)} will be deleted with their tags, notes and activity. Their payments stay in Payments, from a deleted person.`}
        </WrapDescription>
        <Consequences>
          <li>
            <Icon icon={MailX} size={16} />
            <span>Emails to them stop, including automatic ones</span>
          </li>
          <li>
            <Icon icon={BellOff} size={16} />
            <span>They aren&apos;t notified, so tell them yourself if needed</span>
          </li>
        </Consequences>
        <DeleteBody
          onSubmit={(e) => {
            e.preventDefault();
            if (!acked) {
              setMissed(true);
              return;
            }
            sub.run(onConfirm);
          }}
        >
          {paying.length > 0 && (
            <InlineAlert tone="danger" icon={CreditCard}>
              {payingText}
            </InlineAlert>
          )}
          <Field label={`To confirm, type "${ACK}"`} error={missed && !acked ? `Type "${ACK}" to delete` : undefined}>
            {(props) => (
              <Input
                {...props}
                value={typed}
                placeholder={ACK}
                autoComplete="off"
                spellCheck={false}
                onChange={(e) => {
                  setTyped(e.target.value);
                  if (missed) setMissed(false);
                }}
              />
            )}
          </Field>
          {sub.phase === "error" && <SubmitNote submit={sub} />}
          <AlertDialogActions>
            <AlertDialogCancel asChild>
              <CancelButton />
            </AlertDialogCancel>
            <BusyButton type="submit" $variant="danger" icon={Trash2} busy={sub.busy}>
              {one ? "Delete person" : `Delete ${people.length} people`}
            </BusyButton>
          </AlertDialogActions>
        </DeleteBody>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/* ---------- unsubscribing and cancelling ---------- */

/** Selected people left as they are, said after the description: ". 2 people are already unsubscribed". */
const skippedText = (n: number, one: string, many: string) => (n > 0 ? `. ${n === 1 ? `1 person ${one}` : `${n} people ${many}`}` : "");

/**
 * An admin stops every email to these people (e.g. they asked by phone or in person). Their membership and payments
 * carry on. `skipped` counts selected people who were already unsubscribed; they are left as they are.
 */
export function UnsubscribePeopleDialog({
  open,
  onOpenChange,
  people,
  skipped = 0,
  onConfirm,
}: DialogBase & { people: Member[]; skipped?: number; onConfirm: () => void }) {
  const lab = useStateLab({ notApplicable: [...DIALOG_NOT_APPLICABLE, ...NO_ITEMS, ...NO_CONFLICT, "validationError"] });
  const sub = useSubmit(lab);
  const one = people.length === 1;
  const description = one ? "Their membership and payments carry on" : `${listOf(people)} keep their memberships and payments`;
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent
        onOpenAutoFocus={(event) => {
          // The dialog itself takes focus, not a button, so nothing looks pre-chosen.
          event.preventDefault();
          (event.currentTarget as HTMLElement).focus();
        }}
      >
        <WrapTitle>{one ? `Unsubscribe ${fullName(people[0])} from emails?` : `Unsubscribe ${people.length} people from emails?`}</WrapTitle>
        <WrapDescription>
          {lab.longText ? `${description} (${LONG_EMAIL})` : description}
          {skippedText(skipped, "is already unsubscribed", "are already unsubscribed")}
        </WrapDescription>
        <Consequences>
          <li>
            <Icon icon={MailX} size={16} />
            <span>Every email to them stops, including automatic ones and any waiting to go out</span>
          </li>
          <li>
            <Icon icon={BellOff} size={16} />
            <span>They aren&apos;t notified, so tell them yourself if needed</span>
          </li>
        </Consequences>
        {sub.phase === "error" && (
          <Gap>
            <SubmitNote submit={sub} />
          </Gap>
        )}
        <AlertDialogActions>
          <AlertDialogCancel asChild>
            <CancelButton />
          </AlertDialogCancel>
          <BusyButton type="button" $variant="danger" icon={MailX} busy={sub.busy} onClick={() => sub.run(onConfirm)}>
            {one ? "Unsubscribe" : `Unsubscribe ${people.length} people`}
          </BusyButton>
        </AlertDialogActions>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/**
 * An admin ends these people's memberships. They move to Cancelled and stay findable. Their past payments stay as
 * they are. When anyone here is billed by PayPal, their payments stop for good: a warning names them and there's no Undo.
 * The dismiss button says "Keep membership", so it can't be mistaken for the confirm button.
 */
export function CancelMembershipDialog({
  open,
  onOpenChange,
  people,
  skipped = 0,
  onConfirm,
}: DialogBase & { people: Member[]; skipped?: number; onConfirm: () => void }) {
  const lab = useStateLab({ notApplicable: [...DIALOG_NOT_APPLICABLE, ...NO_ITEMS, ...NO_CONFLICT, "validationError"] });
  const sub = useSubmit(lab);
  const one = people.length === 1;
  const paying = people.filter(isPaying);
  const description = one ? "They move to Cancelled and stay findable there" : `${listOf(people)} move to Cancelled and stay findable there`;
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent
        onOpenAutoFocus={(event) => {
          // The dialog itself takes focus, not a button, so nothing looks pre-chosen.
          event.preventDefault();
          (event.currentTarget as HTMLElement).focus();
        }}
      >
        <WrapTitle>{one ? `Cancel ${fullName(people[0])}'s membership?` : `Cancel ${people.length} memberships?`}</WrapTitle>
        <WrapDescription>
          {lab.longText ? `${description} (${LONG_EMAIL})` : description}
          {skippedText(skipped, "has already cancelled", "have already cancelled")}
        </WrapDescription>
        <Consequences>
          <li>
            <Icon icon={Mail} size={16} />
            <span>They get an email about the cancellation, unless emails to them bounce</span>
          </li>
        </Consequences>
        {paying.length > 0 && (
          <Gap>
            <InlineAlert tone="danger" icon={CreditCard}>
              {`${whoPays(people, paying)} for a membership. Their payments stop for good, so this can't be undone`}
            </InlineAlert>
          </Gap>
        )}
        {sub.phase === "error" && (
          <Gap>
            <SubmitNote submit={sub} />
          </Gap>
        )}
        <AlertDialogActions>
          <AlertDialogCancel asChild>
            <CancelButton>{one ? "Keep membership" : "Keep memberships"}</CancelButton>
          </AlertDialogCancel>
          <BusyButton type="button" $variant="danger" icon={UserX} busy={sub.busy} onClick={() => sub.run(onConfirm)}>
            {one ? "Cancel membership" : `Cancel ${people.length} memberships`}
          </BusyButton>
        </AlertDialogActions>
      </AlertDialogContent>
    </AlertDialog>
  );
}
