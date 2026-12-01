"use client";

import { styled } from "next-yak";
import { useState } from "react";
import { ArrowLeft, Check, CircleAlert, Copy, ExternalLink, Info, Mail, MoreHorizontal, RotateCw, Search, Settings, Trash2, UsersRound } from "lucide-react";
import {
  CommandPalette,
  CommandPaletteGroup,
  CommandPaletteItem,
  CommandPaletteLoading,
  CommandPaletteMatch,
  CommandPaletteMessage,
} from "@/components/ui/CommandPalette";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Button, CancelButton } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogClose,
  DialogActions,
} from "@/components/ui/Dialog";
import {
  AlertDialog,
  AlertDialogTrigger,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogCancel,
  AlertDialogAction,
  AlertDialogActions,
} from "@/components/ui/AlertDialog";
import { Popover, PopoverTrigger, PopoverContent, PopoverActions } from "@/components/ui/Popover";
import { Tooltip, TooltipProvider } from "@/components/ui/Tooltip";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuCheckboxItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "@/components/ui/DropdownMenu";
import { HoverCard, HoverCardTrigger, HoverCardContent, HoverCardTriggerLink } from "@/components/ui/HoverCard";
import { AppToastProvider, useToast } from "@/components/ui/Toast";
import {
  Sheet,
  SheetTrigger,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetBody,
  SheetFooter,
} from "@/components/ui/Sheet";
import { Badge } from "@/components/ui/Badge";

const Row = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3);
`;

const Field = styled.div`
  margin-bottom: var(--space-4);
`;

const HoverCardBody = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
`;

const HoverCardName = styled.p`
  margin: 0;
  font-size: var(--text-sm);
  font-weight: var(--weight-medium);
  line-height: var(--leading-ui);
  color: var(--color-text);
`;

const HoverCardMeta = styled.p`
  margin: 0;
  font-size: var(--text-xs);
  line-height: var(--leading-ui);
  color: var(--color-text-muted);
`;

function DialogDemo() {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button $variant="primary">Edit profile</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>Edit profile</DialogTitle>
        <DialogDescription>Update your display name and bio. Changes save automatically.</DialogDescription>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setOpen(false);
          }}
        >
          <Field>
            <Label htmlFor="demo-name">Name</Label>
            <Input id="demo-name" name="name" placeholder="Jane Doe" defaultValue="Jane Doe" />
          </Field>
          <Field>
            <Label htmlFor="demo-bio">Bio</Label>
            <Input id="demo-bio" name="bio" placeholder="Tell us about yourself" />
          </Field>
          <DialogActions>
            <DialogClose asChild>
              <CancelButton />
            </DialogClose>
            <Button type="submit">
              <Icon icon={Check} size={16} />
              Save changes
            </Button>
          </DialogActions>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function FullDialogDemo() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button $variant="secondary">Open full screen</Button>
      </DialogTrigger>
      <DialogContent size="full" showClose={false}>
        <DialogClose asChild>
          <Button $variant="ghost" aria-label="Back" style={{ marginTop: "var(--space-4)" }}>
            <Icon icon={ArrowLeft} size={16} />
            Back
          </Button>
        </DialogClose>
        <DialogTitle>Edit survey</DialogTitle>
        <DialogDescription>A full-screen dialog for a tool that needs the room. This one brings its own Back button.</DialogDescription>
      </DialogContent>
    </Dialog>
  );
}

function AlertDialogDemo() {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button $variant="danger">Delete project</Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogTitle>Delete project?</AlertDialogTitle>
        <AlertDialogDescription>
          This will permanently delete the project and all of its data. This action cannot be undone.
        </AlertDialogDescription>
        <AlertDialogActions>
          <AlertDialogCancel asChild>
            <CancelButton />
          </AlertDialogCancel>
          <AlertDialogAction asChild>
            <Button $variant="danger">
              <Icon icon={Trash2} size={16} />
              Delete project
            </Button>
          </AlertDialogAction>
        </AlertDialogActions>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function PopoverDemo() {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button $variant="secondary">Share</Button>
      </PopoverTrigger>
      <PopoverContent>
        <Field style={{ marginBottom: 0 }}>
          <Label htmlFor="demo-link">Link</Label>
          <Input id="demo-link" readOnly defaultValue="https://example.com/s/abc123" />
        </Field>
        <PopoverActions>
          <Button $size="sm" style={{ width: "100%" }}>
            Copy link
          </Button>
        </PopoverActions>
      </PopoverContent>
    </Popover>
  );
}

function TooltipDemo() {
  return (
    <Tooltip content="Cohorts run every quarter and are free to join.">
      <Button $variant="ghost" $size="sm" aria-label="More info">
        <Icon icon={Info} size={16} />
      </Button>
    </Tooltip>
  );
}

function DelayedTooltipDemo() {
  return (
    <Tooltip content="Everyone on SDC's email list, and who has paid access." side="right" delayDuration={600} pinOnClick={false}>
      <Button $variant="ghost">Community</Button>
    </Tooltip>
  );
}

/** When one item has an icon, every item in that menu has one. */
function IconMenuDemo() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button $variant="ghost" aria-label="More actions">
          <Icon icon={MoreHorizontal} size={16} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuItem>
          <Icon icon={ExternalLink} size={16} />
          Open link
        </DropdownMenuItem>
        <DropdownMenuItem>
          <Icon icon={Copy} size={16} />
          Duplicate
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem>
          <Icon icon={Trash2} size={16} />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function DropdownMenuDemo() {
  const [sort, setSort] = useState("newest");
  const [showActivity, setShowActivity] = useState(true);
  const [showPanel, setShowPanel] = useState(false);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button $variant="secondary">Options</Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuLabel>Actions</DropdownMenuLabel>
        <DropdownMenuItem>
          New file
          <DropdownMenuShortcut>⌘N</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem>
          Rename
          <DropdownMenuShortcut>⌘R</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem disabled>
          Duplicate
          <DropdownMenuShortcut>⌘D</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Sort by</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={sort} onValueChange={setSort}>
          <DropdownMenuRadioItem value="newest">Newest first</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="oldest">Oldest first</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>View</DropdownMenuLabel>
        <DropdownMenuCheckboxItem checked={showActivity} onCheckedChange={setShowActivity}>
          Show activity
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem checked={showPanel} onCheckedChange={setShowPanel}>
          Show side panel
        </DropdownMenuCheckboxItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function HoverCardDemo() {
  return (
    <HoverCard>
      <HoverCardTrigger asChild>
        <HoverCardTriggerLink type="button">@janedoe</HoverCardTriggerLink>
      </HoverCardTrigger>
      <HoverCardContent>
        <HoverCardBody>
          <HoverCardName>Jane Doe</HoverCardName>
          <HoverCardMeta>Product designer at Acme Co.</HoverCardMeta>
          <HoverCardMeta>Joined March 2021</HoverCardMeta>
        </HoverCardBody>
      </HoverCardContent>
    </HoverCard>
  );
}

function SheetDemo() {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button $variant="secondary">View partner</Button>
      </SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Northside Food Bank</SheetTitle>
          <SheetDescription>Partner since January 2026</SheetDescription>
          <Row style={{ marginTop: "var(--space-1)" }}>
            <Badge $variant="success">Active</Badge>
          </Row>
        </SheetHeader>
        <SheetBody>
          <Field style={{ marginBottom: "var(--space-4)" }}>
            <Label>Contacts</Label>
          </Field>
          <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-text-muted)" }}>
            Amara Okafor · amara@northsidefood.org
          </p>
        </SheetBody>
        <SheetFooter>
          <Button $variant="danger">Remove access</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

/** `size="wide"` and a header with `actions`: the title, the ⋯ menu and the close button share one row. */
function WideSheetDemo() {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button $variant="secondary">View member</Button>
      </SheetTrigger>
      <SheetContent size="wide">
        <SheetHeader
          actions={
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button $variant="ghost" $size="sm" aria-label="Actions for Amara Okafor" style={{ aspectRatio: 1, padding: 0 }}>
                  <Icon icon={MoreHorizontal} size={16} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem>
                  <Icon icon={Copy} size={16} />
                  Copy email
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          }
        >
          <SheetTitle>Amara Okafor</SheetTitle>
          <SheetDescription>amara@example.org</SheetDescription>
        </SheetHeader>
        <SheetBody>
          <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-text-muted)" }}>
            Wide sheets fit content with its own width, such as a 600px email.
          </p>
        </SheetBody>
      </SheetContent>
    </Sheet>
  );
}

function ToastDemo() {
  const { toast } = useToast();
  return (
    <>
      <Button $variant="secondary" onClick={() => toast({ title: "Saved your changes" })}>
        Show toast
      </Button>
      <Button
        $variant="secondary"
        onClick={() => toast({ title: "Deleted Jane Doe", actionLabel: "Undo", onAction: () => {} })}
      >
        Show toast with Undo
      </Button>
      <Button
        $variant="secondary"
        onClick={() =>
          toast({ title: "Couldn't delete the project", tone: "danger", actionLabel: "Try again", onAction: () => {} })
        }
      >
        Show failed toast
      </Button>
    </>
  );
}

export function OverlayDemos() {
  return (
    <TooltipProvider>
      <AppToastProvider>
        <Row>
          <DialogDemo />
          <FullDialogDemo />
          <AlertDialogDemo />
          <PopoverDemo />
          <TooltipDemo />
          <DelayedTooltipDemo />
          <DropdownMenuDemo />
          <IconMenuDemo />
          <HoverCardDemo />
          <ToastDemo />
          <SheetDemo />
          <WideSheetDemo />
          <CommandPaletteDemo />
        </Row>
      </AppToastProvider>
    </TooltipProvider>
  );
}

const PALETTE_DEMO = [
  { label: "People", icon: UsersRound },
  { label: "Automatic emails", icon: Mail },
  { label: "Settings", icon: Settings },
];

/** Every state of the palette: results with a bolded match, loading, a failed group with a retry, and nothing found. */
function CommandPaletteDemo() {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const pages = PALETTE_DEMO.flatMap((p) => {
    const at = p.label.toLowerCase().indexOf(query);
    return at >= 0 ? [{ ...p, range: query ? ([at, at + query.length] as const) : null }] : [];
  });
  return (
    <>
      <Button $variant="secondary" onClick={() => setOpen(true)}>
        Open command palette
      </Button>
      <CommandPalette
        open={open}
        onOpenChange={setOpen}
        label="Search"
        placeholder="Search pages"
        search={search}
        onSearchChange={setSearch}
        empty={
          pages.length === 0 ? (
            <EmptyState
              icon={Search}
              title="No matches"
              action={
                <Button $variant="secondary" onClick={() => setSearch("")}>
                  Clear search
                </Button>
              }
            />
          ) : undefined
        }
      >
        <CommandPaletteGroup heading="Pages">
          {pages.map((p) => (
            <CommandPaletteItem
              key={p.label}
              value={p.label}
              icon={p.icon}
              label={<CommandPaletteMatch text={p.label} range={p.range} />}
              onSelect={() => setOpen(false)}
            />
          ))}
        </CommandPaletteGroup>
        <CommandPaletteGroup heading="People">
          <CommandPaletteLoading label="Finding people…" />
        </CommandPaletteGroup>
        <CommandPaletteGroup>
          <CommandPaletteMessage icon={CircleAlert} tone="danger">
            Couldn’t load automatic emails
          </CommandPaletteMessage>
          <CommandPaletteItem value="retry" icon={RotateCw} label="Try again" onSelect={() => {}} />
        </CommandPaletteGroup>
      </CommandPalette>
    </>
  );
}
