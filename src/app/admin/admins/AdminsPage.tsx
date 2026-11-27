"use client";

import * as React from "react";
import { styled } from "next-yak";
import { Copy, LogOut, Plus, UserMinus } from "lucide-react";
import { ListPage, ListPageHeader } from "@/components/patterns/ListPage";
import {
  AlertDialog,
  AlertDialogAction,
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
import { useToast } from "@/components/ui/Toast";
import { isEmail, ME, SEED_ADMINS, type Admin } from "./data";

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
    padding: 0 var(--space-4) var(--space-4);
  }
`;

const FormStack = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  margin-top: var(--space-4);
`;

/* Text on both, so the state never rides on color alone. */
function Status({ admin }: { admin: Admin }) {
  return admin.signedIn ? <Badge $variant="success">Active</Badge> : <Badge $variant="warning">Invited</Badge>;
}

function AdminsScreen() {
  const { toast } = useToast();
  const [admins, setAdmins] = React.useState(SEED_ADMINS);
  const [inviteOpen, setInviteOpen] = React.useState(false);
  const [removing, setRemoving] = React.useState<Admin | null>(null);

  // The last admin can't leave, so SDC is never locked out.
  const canLeave = admins.length > 1;
  const self = removing?.id === ME;

  const confirmRemove = () => {
    if (!removing) return;
    setAdmins((list) => list.filter((a) => a.id !== removing.id));
    toast({ title: self ? "You left the admin portal" : `${removing.name} is no longer an admin` });
    setRemoving(null);
  };

  const removeButton = (a: Admin) => {
    const mine = a.id === ME;
    if (mine && !canLeave) return null;
    return (
      <Button
        type="button"
        $variant="outline"
        $size="sm"
        aria-label={mine ? "Leave the admin portal" : `Remove ${a.name}`}
        onClick={() => setRemoving(a)}
      >
        <Icon icon={mine ? LogOut : UserMinus} size={16} />
        {mine ? "Leave" : "Remove"}
      </Button>
    );
  };

  return (
    <ListPage>
      <ListPageHeader
        title="Admins"
        actions={
          <Button type="button" onClick={() => setInviteOpen(true)}>
            <Icon icon={Plus} />
            Invite admin
          </Button>
        }
      />
      <Grid aria-label="Admins">
        {admins.map((a) => (
          <Item key={a.id}>
            <AdminCard>
              <CardBody>
                <NameRow>
                  <Name>{a.id === ME ? `${a.name} (you)` : a.name}</Name>
                  <Status admin={a} />
                </NameRow>
                <EmailCopy
                  type="button"
                  $variant="ghost"
                  $size="sm"
                  aria-label={`Copy ${a.email}`}
                  onClick={() =>
                    navigator.clipboard?.writeText(a.email).then(
                      () => toast({ title: `Copied ${a.email}` }),
                      () => toast({ title: "Couldn't copy. Select it below to copy it yourself", description: a.email }),
                    )
                  }
                >
                  <span>{a.email}</span>
                  <CopyHint aria-hidden="true">
                    <Icon icon={Copy} size={14} />
                  </CopyHint>
                </EmailCopy>
              </CardBody>
              {removeButton(a) && <Actions>{removeButton(a)}</Actions>}
            </AdminCard>
          </Item>
        ))}
      </Grid>

      {inviteOpen && (
        <InviteDialog
          existing={admins.map((a) => a.email.toLowerCase())}
          onClose={() => setInviteOpen(false)}
          onInvite={(name, email) => {
            setAdmins((list) => [...list, { id: `a${list.length + 1}-${email}`, name, email, signedIn: false }]);
            toast({ title: `Invite sent to ${email}` });
            setInviteOpen(false);
          }}
        />
      )}

      <AlertDialog open={removing !== null} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogTitle>
            {self ? "Leave the admin portal?" : `Remove ${removing?.name} as an admin?`}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {self ? "You lose access right away." : "They lose access right away."}
          </AlertDialogDescription>
          <AlertDialogActions>
            <AlertDialogCancel asChild>
              <Button type="button" $variant="secondary">
                Cancel
              </Button>
            </AlertDialogCancel>
            <AlertDialogAction asChild>
              <Button type="button" $variant="danger" onClick={confirmRemove}>
                {self ? "Leave" : "Remove admin"}
              </Button>
            </AlertDialogAction>
          </AlertDialogActions>
        </AlertDialogContent>
      </AlertDialog>
    </ListPage>
  );
}

function InviteDialog({
  existing,
  onClose,
  onInvite,
}: {
  existing: string[];
  onClose: () => void;
  onInvite: (name: string, email: string) => void;
}) {
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [errors, setErrors] = React.useState<{ name?: string; email?: string }>({});

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!name.trim()) next.name = "Enter their name.";
    if (!isEmail(email)) next.email = "Enter an email address like name@example.org.";
    else if (existing.includes(email.trim().toLowerCase())) next.email = "This person is already an admin.";
    setErrors(next);
    if (next.name || next.email) return;
    onInvite(name.trim(), email.trim());
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogTitle>Invite admin</DialogTitle>
        <form onSubmit={submit} noValidate>
          <FormStack>
            <Field label="Full name" error={errors.name}>
              {(props) => (
                <Input {...props} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
              )}
            </Field>
            <Field label="Email address" error={errors.email}>
              {(props) => (
                <Input
                  {...props}
                  type="email"
                  autoComplete="off"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              )}
            </Field>
          </FormStack>
          <DialogActions>
            <DialogClose asChild>
              <Button type="button" $variant="secondary">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit">Send invite</Button>
          </DialogActions>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Toasts come from the design shell's provider. */
export function AdminsPage() {
  return <AdminsScreen />;
}
