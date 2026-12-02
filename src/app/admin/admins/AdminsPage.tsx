"use client";

import * as React from "react";
import { unstable_rethrow, useRouter } from "next/navigation";
import { styled } from "next-yak";
import { Copy, LogOut, Plus, Send, UserMinus } from "lucide-react";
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
import { DisabledReason } from "@/components/ui/DisabledReason";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { addAdmin, removeAdmin } from "@/features/admins/actions";
import { resendSignInLink } from "@/features/people/actions";
import { DEMO_DATA } from "@/lib/demoData";
import { isEmail, ME, SEED_ADMINS, type Admin } from "./data";
import { SkeletonBlock } from "../outbox/_components/Skeleton";

/** What the server page loads when demo data is off. */
export interface AdminsInitial {
  meId: string;
  admins: Admin[];
}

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
    white-space: normal;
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

function AdminsScreen({ initial }: { initial?: AdminsInitial }) {
  const { toast } = useToast();
  const router = useRouter();
  const meId = initial?.meId ?? ME;
  const [admins, setAdmins] = React.useState(initial?.admins ?? SEED_ADMINS);
  // After router.refresh() the server sends the real list again.
  const [seen, setSeen] = React.useState(initial);
  if (initial !== seen) {
    setSeen(initial);
    if (initial) setAdmins(initial.admins);
  }
  const [inviteOpen, setInviteOpen] = React.useState(false);
  const [removing, setRemoving] = React.useState<Admin | null>(null);

  // The last admin can't leave, so SDC is never locked out.
  const canLeave = admins.length > 1;
  const self = removing?.id === meId;

  const confirmRemove = async () => {
    if (!removing) return;
    const gone = removing;
    const before = admins;
    setRemoving(null);
    setAdmins((list) => list.filter((a) => a.id !== gone.id));
    if (DEMO_DATA) {
      toast({ title: self ? "You left the admin portal" : `${gone.name} is no longer an admin` });
      return;
    }
    // Leaving signs you out and redirects to the goodbye screen, so this only returns when it failed or someone else was removed.
    const result = await removeAdmin(gone.id).catch((error: unknown) => {
      unstable_rethrow(error);
      return null;
    });
    if (result?.status === "success") {
      toast({ title: `${gone.name} is no longer an admin` });
      router.refresh();
      return;
    }
    setAdmins(before);
    toast({ title: result?.message ?? "We couldn’t remove this admin. Try again." });
  };

  // Someone invited who hasn't signed in yet can be sent their sign-in link again (e.g. the first invite didn't send).
  const [resendingId, setResendingId] = React.useState<string | null>(null);
  const resend = async (a: Admin) => {
    if (resendingId) return;
    setResendingId(a.id);
    let sent = DEMO_DATA;
    if (!DEMO_DATA) {
      try {
        sent = (await resendSignInLink("admin", a.email)).status === "success";
      } catch (e) {
        unstable_rethrow(e);
      }
    }
    setResendingId(null);
    toast({ title: sent ? `Invite sent again to ${a.email}` : `We couldn’t resend the invite to ${a.email}. Try again.` });
  };

  const resendButton = (a: Admin) =>
    a.signedIn ? null : (
      <Button
        type="button"
        $variant="outline"
        $size="sm"
        aria-busy={resendingId === a.id}
        aria-label={`Resend invite to ${a.name}`}
        onClick={() => void resend(a)}
      >
        <Icon icon={Send} size={16} />
        Resend invite
      </Button>
    );

  const removeButton = (a: Admin) => {
    const mine = a.id === meId;
    // The last admin can't leave, so SDC is never locked out. The button stays and says why.
    if (mine && !canLeave) {
      return (
        <DisabledReason reason="You're the only admin. Add another admin before you leave.">
          <Button type="button" $variant="outline" $size="sm" disabled aria-label="Leave the admin portal">
            <Icon icon={LogOut} size={16} />
            Leave
          </Button>
        </DisabledReason>
      );
    }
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
                  <Name>{a.id === meId ? `${a.name} (you)` : a.name}</Name>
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
              <Actions>
                {resendButton(a)}
                {removeButton(a)}
              </Actions>
            </AdminCard>
          </Item>
        ))}
      </Grid>

      {inviteOpen && (
        <InviteDialog
          existing={admins.map((a) => a.email.toLowerCase())}
          onClose={() => setInviteOpen(false)}
          onInvite={async (name, email) => {
            if (DEMO_DATA) {
              setAdmins((list) => [...list, { id: `a${list.length + 1}-${email}`, name, email, signedIn: false }]);
              toast({ title: `Invite sent to ${email}` });
              setInviteOpen(false);
              return null;
            }
            const form = new FormData();
            form.set("fullName", name);
            form.set("email", email);
            const result = await addAdmin({ status: "idle" }, form).catch(() => null);
            if (!result || result.status !== "success") {
              // Field errors stay in the dialog; anything else goes there as the email's error so it can be retried.
              return { email: result?.fieldErrors?.email ?? result?.message ?? "We couldn’t add this admin. Try again.", name: result?.fieldErrors?.fullName };
            }
            toast({ title: result.message ?? `Invite sent to ${email}` });
            setInviteOpen(false);
            router.refresh();
            return null;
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
              <Button type="button" $variant="danger" onClick={() => void confirmRemove()}>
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
  onInvite: (name: string, email: string) => Promise<{ name?: string; email?: string } | null>;
}) {
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [errors, setErrors] = React.useState<{ name?: string; email?: string }>({});

  const [sending, setSending] = React.useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending) return;
    const next: typeof errors = {};
    if (!name.trim()) next.name = "Enter their name.";
    if (!isEmail(email)) next.email = "Enter an email address like name@example.org.";
    else if (existing.includes(email.trim().toLowerCase())) next.email = "This person is already an admin.";
    setErrors(next);
    if (next.name || next.email) return;
    setSending(true);
    const problem = await onInvite(name.trim(), email.trim());
    setSending(false);
    if (problem) setErrors(problem);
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
const LoadingHidden = styled.span`
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
`;

/* One line of text at its real height, for a placeholder. */
const LoadingLine = styled.span<{ $height: string }>`
  display: flex;
  align-items: center;
  height: ${({ $height }) => $height};
`;

/** Admins while they load (loading.tsx): the title, Invite admin, and placeholder cards in the real grid. */
export function AdminsLoading() {
  return (
    <ListPage aria-busy="true">
      <LoadingHidden role="status">Loading admins</LoadingHidden>
      <ListPageHeader
        title="Admins"
        actions={<SkeletonBlock aria-hidden="true" $width="calc(var(--space-8) * 2)" $height="calc(var(--space-6) + var(--space-1))" $radius="var(--radius-md)" />}
      />
      <Grid aria-hidden="true">
        {["55%", "45%", "50%"].map((w) => (
          <Item key={w}>
            <AdminCard>
              <CardBody>
                <LoadingLine $height="calc(var(--text-md) * var(--leading-heading))">
                  <SkeletonBlock $width={w} />
                </LoadingLine>
                <LoadingLine $height="calc(var(--text-sm) * var(--leading-body))">
                  <SkeletonBlock $width="70%" />
                </LoadingLine>
              </CardBody>
              <Actions>
                <SkeletonBlock $width="calc(var(--space-8) + var(--space-4))" $height="var(--space-6)" $radius="var(--radius-md)" />
              </Actions>
            </AdminCard>
          </Item>
        ))}
      </Grid>
    </ListPage>
  );
}

export function AdminsPage({ initial }: { initial?: AdminsInitial }) {
  return <AdminsScreen initial={initial} />;
}
