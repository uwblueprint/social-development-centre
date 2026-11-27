"use client";

import { useActionState, useRef, useState } from "react";
import { CircleAlert, Copy, LogOut, Plus, Send, UserMinus } from "lucide-react";
import { styled } from "next-yak";
import { ListPage, ListPageHeader } from "@/components/patterns/ListPage";
import {
  AlertDialog,
  AlertDialogActions,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/AlertDialog";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardFooter } from "@/components/ui/Card";
import { Dialog, DialogActions, DialogClose, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/Input";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { useToast } from "@/components/ui/Toast";
import { FormError } from "@/features/auth/AuthScreen";
import { resendSignInLink } from "@/features/people/actions";
import { displayName, type PersonRow } from "@/features/people/person";
import { fieldError, idleState, type ActionState } from "@/lib/forms";
import { addAdmin, removeAdmin } from "./actions";

const Grid = styled.ul`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr));
  gap: var(--space-4);
  margin: 0;
  padding: 0;
  list-style: none;
`;

const Item = styled.li`
  display: flex;
  min-width: 0;
`;

/* Flat and compact (PM, 24 Nov): a border, no shadow, 16px inside. Doubled class so the kit Card's own CSS can't win. */
const AdminCard = styled(Card)`
  && {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
    box-shadow: none;
  }
`;

const CardBody = styled(CardContent)`
  && {
    display: flex;
    flex: 1;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-1);
    min-width: 0;
    padding: var(--space-4);
  }
`;

const NameRow = styled.div`
  /* Full width, so the status sits on the card's right edge (the body lines items up at the start for the email). */
  align-self: stretch;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-3);
`;

const Name = styled.span`
  min-width: 0;
  font-size: var(--text-md);
  font-weight: var(--weight-medium);
  line-height: var(--leading-heading);
  color: var(--color-text);
  overflow-wrap: anywhere;
`;

/* The copy icon after an email: only while the email is hovered or focused, and always taking its room so nothing shifts. */
const CopyHint = styled.span`
  display: inline-flex;
  flex: none;
  opacity: 0;
`;

/* An email that copies on click, as on People: reads as muted text, with the ghost button's hover fill and focus ring. */
const EmailCopy = styled(Button)`
  &&& {
    height: auto;
    min-height: var(--pill-height);
    max-width: calc(100% + var(--space-2) * 2);
    margin: 0 calc(var(--space-2) * -1);
    padding: 0 var(--space-2);
    justify-content: flex-start;
    gap: var(--space-1);
    font-size: var(--text-sm);
    font-weight: var(--weight-regular);
    color: var(--color-text-muted);
    text-align: left;
  }
  & > span:first-child {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  &:is(:hover, :focus-visible) > ${CopyHint} {
    opacity: 1;
  }
  /* One step darker than the row hover it sits on, so the email still reads as its own target (PM, 24 Nov). */
  &&&:hover:not(:disabled) {
    background: var(--color-bg-selected);
  }
`;

const Actions = styled(CardFooter)`
  && {
    flex-wrap: wrap;
    padding: 0 var(--space-4) var(--space-4);
  }
`;

const FormStack = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  margin-top: var(--space-4);
`;

type NewAdmin = { fullName: string; email: string };
const idleInvite: ActionState<NewAdmin> = { status: "idle" };

/** Text on both, so the state never rides on color alone. */
function Status({ person }: { person: PersonRow }) {
  return person.hasSignedIn ? <Badge $variant="success">Active</Badge> : <Badge $variant="warning">Invited</Badge>;
}

/** The email has its own column, so a missing name reads "No name" rather than repeating it. */
function nameOf(person: PersonRow, currentAdminId: string) {
  const name = person.name ?? "No name";
  return person.id === currentAdminId ? `${name} (you)` : name;
}

export function AdminsPage({ admins, currentAdminId }: { admins: PersonRow[]; currentAdminId: string }) {
  const { toast } = useToast();
  const [inviteOpen, setInviteOpen] = useState(false);
  // The person being removed stays set while the dialog fades out, so its text doesn't vanish mid-animation.
  const [removeOpen, setRemoveOpen] = useState(false);
  const [removing, setRemoving] = useState<PersonRow | null>(null);
  const [resendingId, setResendingId] = useState<string | null>(null);
  // Set when a removal succeeds: that row's button is gone, so the dialog sends focus to the page heading instead.
  const [removed, setRemoved] = useState(false);
  // The dialogs open from plain buttons (no Radix Trigger), so Radix can't return focus on close. We do.
  const opener = useRef<HTMLElement | null>(null);

  // The last admin can't leave (the database refuses too), so SDC is never locked out.
  const canLeave = admins.length > 1;

  async function resend(person: PersonRow) {
    if (resendingId) return;
    setResendingId(person.id);
    let sent = false;
    try {
      sent = (await resendSignInLink("admin", person.email)).status === "success";
    } catch {
      // A network or server failure: report it like any other failed send.
    } finally {
      setResendingId(null);
    }
    toast({
      title: sent ? `Invite sent again to ${person.email}` : `We couldn’t resend the invite to ${person.email}. Try again.`,
    });
  }

  function rowActions(person: PersonRow) {
    const self = person.id === currentAdminId;
    if (person.hasSignedIn && self && !canLeave) return null;
    return (
      <Actions>
        {!person.hasSignedIn && (
          <Button
            type="button"
            $variant="outline"
            $size="sm"
            aria-busy={resendingId === person.id}
            aria-label={`Resend invite to ${displayName(person)}`}
            onClick={() => void resend(person)}
          >
            <Icon icon={Send} size={16} />
            Resend invite
          </Button>
        )}
        {(!self || canLeave) && (
          <Button
            type="button"
            $variant="outline"
            $size="sm"
            aria-label={self ? "Leave the admin portal" : `Remove ${displayName(person)}`}
            onClick={(event) => {
              opener.current = event.currentTarget;
              setRemoving(person);
              setRemoveOpen(true);
            }}
          >
            <Icon icon={self ? LogOut : UserMinus} size={16} />
            {self ? "Leave" : "Remove"}
          </Button>
        )}
      </Actions>
    );
  }

  const selfRemoval = removing?.id === currentAdminId;

  return (
    <ListPage>
      <ListPageHeader
        title="Admins"
        actions={
          <Button
            type="button"
            onClick={(event) => {
              opener.current = event.currentTarget;
              setInviteOpen(true);
            }}
          >
            <Icon icon={Plus} />
            Invite admin
          </Button>
        }
      />

      <Grid aria-label="Admins">
        {admins.map((person) => (
          <Item key={person.id}>
            <AdminCard>
              <CardBody>
                <NameRow>
                  <Name>{nameOf(person, currentAdminId)}</Name>
                  <Status person={person} />
                </NameRow>
                <EmailCopy
                  type="button"
                  $variant="ghost"
                  $size="sm"
                  aria-label={`Copy ${person.email}`}
                  onClick={() =>
                    navigator.clipboard?.writeText(person.email).then(
                      () => toast({ title: `Copied ${person.email}` }),
                      () => toast({ title: "Couldn't copy. Select it below to copy it yourself", description: person.email }),
                    )
                  }
                >
                  <span>{person.email}</span>
                  <CopyHint aria-hidden="true">
                    <Icon icon={Copy} size={14} />
                  </CopyHint>
                </EmailCopy>
              </CardBody>
              {rowActions(person)}
            </AdminCard>
          </Item>
        ))}
      </Grid>

      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            opener.current?.focus();
          }}
        >
          <InviteForm
            onDone={(message) => {
              setInviteOpen(false);
              toast({ title: message });
            }}
          />
        </DialogContent>
      </Dialog>

      <AlertDialog open={removeOpen} onOpenChange={setRemoveOpen}>
        <AlertDialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (removed) {
              setRemoved(false);
              document.querySelector<HTMLElement>("h1")?.focus();
            } else {
              opener.current?.focus();
            }
          }}
        >
          {removing && (
            <RemoveForm
              key={removing.id}
              person={removing}
              self={selfRemoval}
              onDone={() => {
                setRemoved(true);
                setRemoveOpen(false);
                toast({ title: `${displayName(removing)} is no longer an admin.` });
              }}
            />
          )}
        </AlertDialogContent>
      </AlertDialog>
    </ListPage>
  );
}

/** Mounted only while the dialog is open, so it starts empty each time. */
function InviteForm({ onDone }: { onDone: (message: string) => void }) {
  const [state, formAction] = useActionState(async (prev: ActionState<NewAdmin>, formData: FormData) => {
    const result = await addAdmin(prev, formData);
    if (result.status === "success") onDone(result.message ?? "Invite sent.");
    return result;
  }, idleInvite);

  return (
    <form action={formAction} noValidate>
      <DialogTitle>Invite admin</DialogTitle>
      <FormStack>
        <Field label="Full name" required error={fieldError(state, "fullName")}>
          {(props) => <Input {...props} name="fullName" autoComplete="off" defaultValue={state.data?.fullName} />}
        </Field>
        <Field label="Email address" required error={fieldError(state, "email")}>
          {(props) => (
            <Input {...props} type="email" name="email" autoComplete="off" defaultValue={state.data?.email} />
          )}
        </Field>
        {state.status === "error" && state.message && (
          <FormError role="alert">
            <Icon icon={CircleAlert} size={16} />
            {state.message}
          </FormError>
        )}
      </FormStack>
      <DialogActions>
        <DialogClose asChild>
          <Button type="button" $variant="secondary">
            Cancel
          </Button>
        </DialogClose>
        <SubmitButton>Send invite</SubmitButton>
      </DialogActions>
    </form>
  );
}

/** Mounted only while the dialog is open, so a failed attempt's error is gone when it reopens. */
function RemoveForm({ person, self, onDone }: { person: PersonRow; self: boolean; onDone: () => void }) {
  const [state, formAction] = useActionState(async () => {
    const result = await removeAdmin(person.id);
    // Removing yourself signs you out and redirects, so this only runs for someone else.
    if (result.status === "success") onDone();
    return result;
  }, idleState);

  return (
    <form action={formAction}>
      <AlertDialogTitle>
        {self ? "Leave the admin portal?" : `Remove ${displayName(person)} as an admin?`}
      </AlertDialogTitle>
      <AlertDialogDescription>
        {self
          ? "You’ll lose access right away. Another admin can add you back."
          : "They’ll lose access to the admin portal right away."}
      </AlertDialogDescription>
      {state.status === "error" && state.message && (
        <FormError role="alert">
          <Icon icon={CircleAlert} size={16} />
          {state.message}
        </FormError>
      )}
      <AlertDialogActions>
        <AlertDialogCancel asChild>
          <Button type="button" $variant="secondary">
            Cancel
          </Button>
        </AlertDialogCancel>
        <SubmitButton $variant="danger">{self ? "Leave" : "Remove admin"}</SubmitButton>
      </AlertDialogActions>
    </form>
  );
}
