"use client";

import * as React from "react";
import { keyframes, styled } from "next-yak";
import { ChevronDown, Columns3, Copy, Download, FileUp, Link2, ListChecks, MailX, MoreHorizontal, Plus, Tag as TagIcon, Trash2, UserX, UsersRound, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ListEmptyState, ListPage, ListPageHeader } from "@/components/patterns/ListPage";
import { Badge } from "@/components/ui/Badge";
import { DateRuleEditor, formatDateRule, type DateRule } from "@/components/ui/DateRulePicker";
import { Button, CancelButton } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { Icon } from "@/components/ui/Icon";
import { SearchField } from "@/components/ui/SearchField";
import { Pagination } from "@/components/ui/Pagination";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/Popover";
import { Tooltip } from "@/components/ui/Tooltip";
import { Table, type TableColumn, type TableSort } from "@/components/ui/Table";
import { MarqueeOverlay } from "./MarqueeOverlay";
import { inOwnWidget, isTyping, overlayOpen, plain } from "./listKeys";
import { touches, useMarquee } from "./useMarquee";
import { AppToastProvider, useToast } from "@/components/ui/Toast";
import {
  NO_TIER,
  TODAY,
  demoMembers,
  demoTags,
  demoTiers,
  formatDate,
  lastEmailedAt,
  formatMoney,
  fullName,
  hasGiftedMembership,
  joinedTitle,
  plural,
  tagLine,
  tierLabel,
  totalPaid,
  type ActivityItem,
  type Member,
  type Payment,
  type TagColor,
  type TierRef,
} from "./data";
import { restore, snapshotOf, useUndoableUpdate, type Snapshot } from "./undo";
import { closePushedPanel, openPanelEntry, type PanelEntry } from "@/lib/panelHistory";
import { DEMO_DATA } from "@/lib/demoData";
import { GIFTED_MEMBERSHIP } from "@/features/tiers/gifted";
import type { ActionState } from "@/lib/forms";
import type { PersonDetail } from "@/features/members/types";
import {
  addNote,
  addPerson,
  createTag,
  deleteNote,
  deletePeople as deletePeopleAction,
  editNote,
  importPeople as importPeopleAction,
  loadPerson,
  removeMember,
  setMemberTagOrder,
  tagMembers,
  undoPersonUpdate,
  updatePerson,
  type PersonFields,
  cancelMemberships as cancelMembershipsAction,
  unsubscribeMembers,
  untagMembers,
} from "@/features/members/actions";
import { localDay, tagColorOf, withDetail, type PeopleInitial } from "./real";
import {
  deleteManualPayment,
  recordManualPayment,
  updateManualPayment,
  type ManualMethod,
  type ManualPaymentInput,
  type ManualPaymentResult,
} from "@/features/payments/manual";
import { SAVE_FAILED as DIALOG_SAVE_FAILED, SESSION_EXPIRED as DIALOG_SESSION_EXPIRED } from "./DialogStates";
import { MemberSheet } from "./MemberSheet";
import { QuickSearch, quickCopy } from "./QuickSearch";
import { plainSearch, readView, writeView, type QuickResult, type Vocabulary } from "./quickFilters";
import { signupLinksHref, withQuery } from "@/lib/links";
import { ImportMembersDialog, type NewMember, type TagUpdate } from "./ImportMembersDialog";
import { BulkTagsPopover } from "./BulkTagsPopover";
import { downloadCsv, toCsv } from "./csv";
import { TruncatedText } from "@/components/ui/TruncatedText";
import { Tag } from "@/components/ui/Tag";
import { sortTagNames } from "@/lib/sortTags";
import { SEARCH_FOR, SLOW_SEARCH_FOR, useLabDeferred, useLabLoad, useStateLab } from "@/app/design/_state-lab/useStateLab";
import { VisuallyHidden } from "./SheetStates";
import { AccessState, FilterButtonsLoading, FilterOptionsLoader, ListFailed, ListLoading, StatusBanner, TagsFailed } from "./ListStates";
import {
  AddMemberDialog,
  ConfirmDialog,
  CancelMembershipDialog,
  DeletePeopleDialog,
  isPaying,
  EditDetailsDialog,
  PaymentDialog,
  UnsubscribePeopleDialog,
  type PaymentSaveResult,
  type PersonSaveResult,
} from "./dialogs";

/* ---------- layout ---------- */

/* Search and filters in one row under the header. Narrow: the search takes its own full-width line and the filters scroll beneath it. */
const ToolbarBox = styled.div`
  container-type: inline-size;
  min-width: 0;
`;

const Toolbar = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  min-width: 0;

  @container (max-width: 640px) {
    flex-direction: column;
    flex-wrap: nowrap;
    align-items: stretch;
  }
`;

/* The search is the one thing that shrinks: the filter buttons keep their size, and drop to their own line only when even a small search can't fit beside them. */
const SearchBox = styled.div`
  flex: 1 1 calc(var(--space-8) * 2);
  min-width: calc(var(--space-8) * 2);

  @container (max-width: 640px) {
    flex: none;
    min-width: 0;
  }
`;

/* A filter button at the same height as the search field (the kit's sm and default buttons are shorter). */
/* Same height as the search box, and the kit's body-size text (--text-sm) like the search, table and results line. */
const FilterButton = styled(Button)`
  &&& {
    height: var(--control-height);
    padding: 0 var(--space-3);
  }
  /* Open: a light fill, so it's clear which filter the popover below belongs to. */
  &&&[data-state="open"] {
    background: var(--color-bg-hover);
    border-color: var(--color-border-strong);
  }
  /* Applied: a light green fill and a primary outline, so the page reads as filtered at a glance (the count says how much). */
  &&&[data-applied] {
    background: var(--color-primary-subtle);
    border-color: var(--color-primary);
  }
`;

/* Search row, chips and results line as one block: one tight rhythm inside, the page's rhythm around it (a step tighter before the table). */
const FilterArea = styled.div`
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding-bottom: var(--space-3);
  border-bottom: 1px solid var(--color-border);
`;

/* Header icon buttons are square: as wide as they are tall. Doubled class: the kit Button's own padding can load after
   this on a client-side navigation and would win at equal specificity, widening them (PM, 24 Nov). */
const HeaderIconButton = styled(Button)`
  && {
    aspect-ratio: 1;
    padding: 0;
  }
`;

/* "Add member" with its menu arrow joined on the right, a thin line between them. */
const SplitButton = styled.div`
  display: inline-flex;
  & > button:first-child {
    border-top-right-radius: 0;
    border-bottom-right-radius: 0;
  }
  & > button:last-child {
    aspect-ratio: 1;
    padding: 0;
    border-top-left-radius: 0;
    border-bottom-left-radius: 0;
    border-left: 1px solid color-mix(in srgb, var(--color-on-primary) 35%, transparent);
  }
`;

/* "People" with the count beside it in brackets, smaller and muted, sitting on the title's baseline. */
const TitleRow = styled.span`
  display: inline-flex;
  align-items: baseline;
  gap: var(--space-1);
`;

const TitleCount = styled.span`
  font-size: var(--text-sm);
  font-weight: var(--weight-regular);
  /* 2% looser than the heading's --tracking-tight (-0.02em) it would inherit, i.e. normal (PM, 24 Nov): small digits read cramped. */
  letter-spacing: normal;
  color: var(--color-text-muted);
  font-variant-numeric: tabular-nums;
`;

/* The quick-filter row beside the search. On narrow screens it scrolls sideways inside itself, so the page never does.
   The small padding (cancelled by the margin) gives focus rings room inside the scroll box. */
const FilterRow = styled.div`
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: var(--space-2);
  flex: none;
  max-width: calc(100% + var(--space-2));
  margin: calc(var(--space-1) * -1);
  padding: var(--space-1);
  overflow-x: auto;
  scrollbar-width: thin;

  & > * {
    flex: none;
  }
`;

/* The editor inside a filter's popover: only that filter's control. */
const FilterEditor = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  min-width: 0;
`;

/* Lists in a filter popover sit like a kit menu: the popover's own inset is cancelled so rows get the menu's var(--space-1) inner padding. */
const MenuList = styled.div`
  margin: calc(var(--space-1) - var(--space-3));
`;

const OptionList = styled(MenuList)`
  display: flex;
  flex-direction: column;
  max-height: calc(var(--menu-row-height) * 7.5);
  overflow-y: auto;
  /* The wheel scrolls the list, and never hands the scroll on to the page at the list's ends. */
  overscroll-behavior: contain;

  /* Rows keep their height (long answers wrap to two lines) instead of being squeezed into the list's max height. */
  & > * {
    flex: none;
  }
`;

/* Rows grow with their text: long answers wrap, and the checkbox and the count stay level with the first line. */
const OptionRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  min-height: var(--menu-row-height);
  padding: var(--space-1) var(--space-3);
  /* The whole row ticks its box (see toggleFromRow). Its hover fill runs edge to edge, square. */
  cursor: pointer;

  &:hover {
    background: var(--color-bg-hover);
  }
`;

/* The checkbox row may shrink, so a long label wraps inside it instead of running under the count. */
const OptionCheck = styled.span`
  flex: 1 1 auto;
  min-width: 0;

  /* Box centred on the row, tag pills and wrapped answers alike. */
  & > span {
    display: flex;
    align-items: center;
    max-width: 100%;
  }
  & > span > button {
    margin-top: 0;
  }
  & label {
    min-width: 0;
    overflow-wrap: anywhere;
  }
`;

/* Same size and line height as the label, so the count sits on the label's first line. */
const OptionCount = styled.span`
  flex: none;
  font-size: var(--text-sm);
  line-height: var(--leading-ui);
  color: var(--color-text-muted);
  font-variant-numeric: tabular-nums;
`;

/* The tag list under its search: rows run edge to edge like a menu, scrolling inside the one popover. */
const TagOptionList = styled(OptionList)`
  /* Rows run to the popover's edges, so the hover fill does too, and down to the footer's line, so a scrolled row
     disappears under the line instead of being cut off short of it. */
  margin: 0 calc(var(--space-3) * -1) calc(var(--space-3) * -1);
  scrollbar-width: thin;
  scrollbar-color: var(--color-border-strong) transparent;

  /* With a scrollbar, it sits in its own gutter with room before the counts, like the kit's column filter. */
  &[data-scrolls] {
    scrollbar-gutter: stable;
    padding-right: var(--space-1);
  }
`;

/* How many values an applied filter has, in a small circle after its name. A number, so it isn't carried by the fill alone. */
const AppliedCount = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: var(--space-4);
  height: var(--space-4);
  padding: 0 var(--space-1);
  border-radius: var(--radius-full);
  background: var(--color-primary);
  color: var(--color-on-primary);
  font-size: var(--text-xs);
  font-variant-numeric: tabular-nums;
  line-height: 1;
`;

/* Cancel and Apply at the foot of a staged filter, with Reset on the left when there is something to reset. */
const FilterActions = styled.div`
  display: flex;
  justify-content: flex-end;
  gap: var(--space-2);
  /* A divider and a soft shadow cast up over the list, so the list reads as scrolling under the footer. */
  margin: 0 calc(var(--space-3) * -1);
  padding: var(--space-3) var(--space-3) 0;
  border-top: 1px solid var(--color-border);

  &[data-over-scroll] {
    box-shadow: var(--shadow-up);
  }
  /* Clips the upward shadow so it only falls on the list above, but leaves the focus ring (4px) room on the other sides (PM, 24 Nov: the ring on Apply was cut off). */
  clip-path: inset(calc(var(--space-3) * -1) calc(var(--space-1) * -1) calc(var(--space-1) * -1) calc(var(--space-1) * -1));

  /* Cancel on the far left, as in the kit's footers. */
  & > [data-cancel] {
    margin-right: auto;
  }
`;

const OptionsNote = styled.p`
  margin: 0;
  font-size: var(--text-xs);
  color: var(--color-text-muted);
`;

/* Long answers need room: about 360px on desktop, the screen width minus the page gutters on phones. */
/* The Joined filter: as wide as its calendar, like DateRulePicker's own popover. */
const DatePopover = styled(PopoverContent)`
  &&& {
    width: auto;
    max-width: calc(100vw - var(--space-4) * 2);
  }
`;

const WidePopover = styled(PopoverContent)`
  &&& {
    width: min(calc(var(--space-8) * 5.5), calc(100vw - var(--space-4) * 2));
    max-width: calc(100vw - var(--space-4) * 2);
  }
`;

/* A name with the tags that matched the search, so a tag search shows why each row is there. */
const NameCell = styled.span`
  display: inline-flex;
  min-width: 0;
  max-width: 100%;
  align-items: center;
  gap: var(--space-2);
`;

const NameStack = styled.span`
  display: flex;
  flex-direction: column;
  min-width: 0;
`;

const MobileEmail = styled.span`
  display: none;

  @media (max-width: 639px) {
    display: block;
    /* The viewport minus the select and columns-menu columns and the page gutters, so a long email is cut with an ellipsis instead of widening the table. */
    max-width: calc(100vw - var(--space-7) * 2 - var(--space-6));
    overflow: hidden;
    text-overflow: ellipsis;
    font-size: var(--text-xs);
    color: var(--color-text-muted);
  }
`;

/* Floats at the bottom centre where the toasts show, so selecting people never moves the page. */
const rise = keyframes`
  from { opacity: 0; transform: translate(-50%, var(--space-2)); }
`;
const sink = keyframes`
  to { opacity: 0; transform: translate(-50%, var(--space-2)); }
`;
const SelectionBar = styled.div`
  position: fixed;
  left: 50%;
  bottom: var(--space-5);
  transform: translate(-50%, 0);
  /* Above the page and its sticky headers, below sheets and dialogs. */
  z-index: calc(var(--z-nav) - 1);
  display: flex;
  align-items: center;
  gap: var(--space-1);
  max-width: calc(100vw - var(--space-4) * 2);
  padding: var(--space-1) var(--space-2);
  /* A deep brand green for overlay surfaces, with its own text colour, so the bar and the toasts above it are one family. */
  border: 1px solid var(--color-primary-deep);
  border-radius: var(--radius-lg);
  background: var(--color-primary-deep);
  color: var(--color-on-primary-deep);
  box-shadow: var(--shadow-lg);
  font-size: var(--text-sm);

  /* On a phone every button stays on screen: no gaps, and a second row if the count is long. */
  @media (max-width: 479px) {
    width: max-content;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0;
    padding-inline: var(--space-1);
  }

  &[data-state="open"] {
    animation: ${rise} var(--duration) var(--ease);
  }
  &[data-state="closed"] {
    animation: ${sink} var(--duration) var(--ease) forwards;
    pointer-events: none;
  }
`;

const BarCount = styled.span`
  flex: none;
  padding: 0 var(--space-2);

  @media (max-width: 479px) {
    padding: 0 var(--space-1);
  }
  font-weight: var(--weight-medium);
  white-space: nowrap;
`;

const BarDivider = styled.span`
  flex: none;
  align-self: stretch;
  width: 1px;
  margin: var(--space-1);
  background: var(--color-on-primary-deep);
  opacity: 0.3;

  /* On a phone the bar needs every pixel for its buttons: the dividers lose their side margin. */
  @media (max-width: 479px) {
    margin-inline: 0;
  }
`;

/* Ghost buttons on the dark surface: inverse text, a visible hover fill, and a focus ring in the inverse colour (the usual one is the primary colour, invisible here). */
const BarButton = styled(Button)`
  &&& {
    color: var(--color-on-primary-deep);
    &:hover:not(:disabled):not([aria-disabled="true"]) {
      background: color-mix(in srgb, var(--color-on-primary-deep) 18%, transparent);
    }
    &:focus-visible {
      box-shadow: 0 0 0 2px var(--color-primary-deep), 0 0 0 4px var(--color-on-primary-deep);
    }
  }
`;

/* Square, icon-only. Never squeezed: the bar is sized to fit them at 360px. */
const BarIconButton = styled(BarButton)`
  &&& {
    flex: none;
    width: var(--space-6);
    height: var(--space-6);
    padding: 0;
  }
`;


/* Select all: words where there's room; on a phone the bar is too narrow, so it becomes an icon with a tooltip. */
const WideOnly = styled(BarButton)`
  &&& {
    flex: none;
  }
  @media (max-width: 479px) {
    &&& {
      display: none;
    }
  }
`;
const NarrowOnly = styled(BarIconButton)`
  @media (min-width: 480px) {
    &&& {
      display: none;
    }
  }
`;

/* The bar's one Tags button. It is the popover's trigger, so it takes the trigger's props and ref. */
const BarTagsButton = React.forwardRef<HTMLButtonElement, React.ComponentProps<typeof BarIconButton>>(function BarTagsButton(props, ref) {
  return (
    <Tooltip content="Add or remove tags">
      <BarIconButton ref={ref} type="button" $variant="ghost" aria-label="Add or remove tags" {...props}>
        <Icon icon={TagIcon} size={16} />
      </BarIconButton>
    </Tooltip>
  );
});

const PageBar = styled.div`
  padding-block: var(--space-3);
`;

/*
 * Selected rows: the kit's light hover fill (the darker --color-bg-selected fought with the row lines), as one band with
 * rounded corners: the divider between two selected rows is hidden, and each run of selected rows rounds its outer corners
 * like a hovered row. Done from here because the kit Table has no selected-row prop; a row counts as selected when its
 * checkbox is checked.
 */
const ListWrap = styled.div`
  &&& tbody tr:has([data-member-id] [data-state="checked"]) > td {
    background: var(--color-bg-hover);
  }
  &&& tbody tr:has([data-member-id] [data-state="checked"]) + tr:has([data-member-id] [data-state="checked"]) > td::before {
    background: transparent;
  }
  /* First row of a run: round the top corners. */
  &&& tbody tr:has([data-member-id] [data-state="checked"]):not(tr:has([data-member-id] [data-state="checked"]) + tr) > td:first-child {
    border-top-left-radius: var(--radius-sm);
  }
  &&& tbody tr:has([data-member-id] [data-state="checked"]):not(tr:has([data-member-id] [data-state="checked"]) + tr) > td:last-child {
    border-top-right-radius: var(--radius-sm);
  }
  /* Last row of a run: round the bottom corners. */
  &&& tbody tr:has([data-member-id] [data-state="checked"]):not(:has(+ tr [data-member-id] [data-state="checked"])) > td:first-child {
    border-bottom-left-radius: var(--radius-sm);
  }
  &&& tbody tr:has([data-member-id] [data-state="checked"]):not(:has(+ tr [data-member-id] [data-state="checked"])) > td:last-child {
    border-bottom-right-radius: var(--radius-sm);
  }

  /* Phones: the kit Table has no column visibility, so every column after Name except the columns menu are hidden here and the
     table drops its minimum width, so it fits the screen instead of scrolling. The select column stays. */
  @media (max-width: 639px) {
    &&& table {
      min-width: 0;
    }
    &&& :is(th, td):nth-child(n + 3):not(:last-child) {
      display: none;
    }
  }
`;

/* Room under the last row so it can scroll above the floating bar. */
const BarSpace = styled.div`
  height: var(--space-8);
`;

/* Long names and emails wrap inside their column instead of widening the table. */
const Wrap = styled.span`
  overflow-wrap: anywhere;
`;

/* The copy icon after an email: only while the email is hovered or focused, and always taking its room so nothing shifts. */
const CopyHint = styled.span`
  display: inline-flex;
  flex: none;
  color: var(--color-text-muted);
  opacity: 0;
`;

/* An email that copies on click: reads as plain text in the row, with the ghost button's hover fill and focus ring. */
const EmailCopy = styled(Button)`
  &&& {
    height: auto;
    min-height: var(--pill-height);
    margin: 0 calc(var(--space-2) * -1);
    padding: 0 var(--space-2);
    justify-content: flex-start;
    gap: var(--space-1);
    font-size: inherit;
    color: inherit;
    text-align: left;
    /* An address reads as one unit: never broken across lines. When the table runs out of room it scrolls
       sideways, with the name column frozen, instead of squeezing the email. */
    white-space: nowrap;
    max-width: 100%;
  }
  & > span:first-child {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  &:is(:hover, :focus-visible) > ${CopyHint} {
    opacity: 1;
  }
  /* One step darker than the row hover it sits on, so the email still reads as its own target (PM, 24 Nov). */
  &&&:hover:not(:disabled) {
    background: var(--color-bg-selected);
  }
`;

const Ends = styled.span`
  font-variant-numeric: tabular-nums;
`;

/*
 * The table's select checkboxes: the kit's 20px box (as in the Outbox), centred in the row. The ::after keeps the pointer target at least 24px
 * (WCAG 2.5.8) inside the cell's clip box, which the 24px height makes room for.
 */
const SelectBox = styled.span`
  display: flex;
  align-items: center;
  height: var(--space-5);

  & > button[role="checkbox"] {
    position: relative;
  }
  & > button[role="checkbox"]::after {
    content: "";
    position: absolute;
    inset: calc(var(--space-1) * -1);
  }
`;

/* The Tags column: the person's first two tags, then how many more. */
/* One line: the first tags, then "+N" for the rest. A long tag is cut short rather than wrapping. */
const TagsCell = styled.div`
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: var(--space-1);
  min-width: 0;
`;

/* A long tag name is cut short in the table; the full name is in the member sheet. */
const CellTag = styled(Tag)`
  &&& {
    flex: 0 1 auto;
    min-width: 0;
    max-width: calc(var(--space-8) * 3);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`;

const More = styled.span`
  flex: none;
  color: var(--color-text-muted);
  font-size: var(--text-sm);
  white-space: nowrap;
`;

/* Every tag laid out off-screen, so the cell knows how wide each one is without showing them. */
const TagsProbe = styled.div`
  position: absolute;
  inset-block-start: 0;
  inset-inline-start: 0;
  display: flex;
  gap: var(--space-1);
  visibility: hidden;
  pointer-events: none;
  white-space: nowrap;
`;

const FittedCell = styled(TagsCell)`
  position: relative;
  overflow: hidden;
`;

/**
 * As many of the person's tags as fit the column, in the order an admin put them in the panel, then "+N" for the
 * rest (PM, 1 Dec): widening the column shows more. Always at least one, cut short when even that doesn't fit.
 */
function FittedTags({ tags, colors }: { tags: string[]; colors: Record<string, TagColor | undefined> }) {
  const cellRef = React.useRef<HTMLDivElement>(null);
  const probeRef = React.useRef<HTMLDivElement>(null);
  const [shown, setShown] = React.useState(Math.min(2, tags.length));
  const key = tags.join("\u0000");
  React.useLayoutEffect(() => {
    const cell = cellRef.current;
    const probe = probeRef.current;
    if (!cell || !probe) return;
    const fit = () => {
      const room = cell.clientWidth;
      const gap = parseFloat(getComputedStyle(cell).columnGap) || 0;
      const items = Array.from(probe.children) as HTMLElement[];
      const more = items.pop()?.getBoundingClientRect().width ?? 0;
      const widths = items.map((el) => el.getBoundingClientRect().width);
      let used = 0;
      let fits = 0;
      for (let i = 0; i < widths.length; i++) {
        const next = used + (i ? gap : 0) + widths[i];
        const left = widths.length - i - 1;
        if (next + (left ? gap + more : 0) > room) break;
        used = next;
        fits = i + 1;
      }
      setShown(Math.max(1, fits));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(cell);
    return () => observer.disconnect();
  }, [key, colors]);
  const rest = tags.length - shown;
  return (
    <FittedCell ref={cellRef}>
      {tags.slice(0, shown).map((t) => (
        <CellTag key={t} color={colors[t]}>
          {t}
        </CellTag>
      ))}
      {rest > 0 && <More>+{rest}</More>}
      <TagsProbe ref={probeRef} aria-hidden="true">
        {tags.map((t) => (
          <CellTag key={t} color={colors[t]}>
            {t}
          </CellTag>
        ))}
        <More>+{tags.length}</More>
      </TagsProbe>
    </FittedCell>
  );
}

/* ---------- filters ---------- */

/** "any": has at least one of the chosen tags. "all": has every one of them. */
type TagMode = "any" | "all";

interface Filters {
  /** Before / After / Between, as on automatic emails. Applied once it has a date. */
  joined: DateRule;
  tags: string[];
  tagMode: TagMode;
  /** People who have none of these tags. */
  notTags: string[];
  /** Which people show. Subscribed and unsubscribed (everyone but people who cancelled) is the default view, not an applied filter. */
  membership: Membership[];
  /** Tier names; "No tier" matches people without one, "Gifted membership" people who pay for one. */
  tier: string[];
}

/** True when a join date fits the rule. A rule with no dates yet matches everyone. */
function joinedMatches(j: Filters["joined"], joinedAt: string) {
  if (!j.from && !j.to) return true;
  if (j.op === "before") return joinedAt < j.from;
  if (j.op === "after") return joinedAt > j.from;
  const [a, b] = j.from && j.to && j.from > j.to ? [j.to, j.from] : [j.from, j.to];
  return (!a || joinedAt >= a) && (!b || joinedAt <= b);
}

/**
 * Where someone stands. Someone who cancelled counts as cancelled, whether or not they were subscribed. "Added without
 * payment" sits on top of that (PM, 26 Nov): an admin added them by hand and no payment is recorded, so they are also
 * subscribed or unsubscribed.
 */
type Membership = "subscribed" | "unsubscribed" | "cancelled" | "unpaid";

const membershipLabels: Record<Membership, string> = {
  subscribed: "Subscribed",
  unsubscribed: "Unsubscribed",
  cancelled: "Cancelled",
  unpaid: "Added without payment",
};

/** The Membership filter's options. Real data doesn't store how someone joined yet, so "Added without payment" is demo only. */
const membershipOptions: Membership[] = DEMO_DATA ? ["subscribed", "unsubscribed", "cancelled", "unpaid"] : ["subscribed", "unsubscribed", "cancelled"];

const membershipOf = (m: Member): Membership => (m.cancelledAt ? "cancelled" : m.subscribed ? "subscribed" : "unsubscribed");

/** Every Membership option that fits them: where they stand, plus "unpaid" when an admin added them and nobody has paid. */
const membershipsOf = (m: Member): Membership[] =>
  !m.cancelledAt && m.howJoined === "Added by an admin" && m.payments.length === 0 ? [membershipOf(m), "unpaid"] : [membershipOf(m)];

/* The default view is subscribed members only (owner, Nov 2026): unsubscribed and cancelled people are a tick away. */
const DEFAULT_MEMBERSHIP: Membership[] = ["subscribed"];

/** True when the membership filter is still the default view. Ticking nothing also means the default. */
const isDefaultMembership = (v: Membership[]) => !v.length || (v.length === DEFAULT_MEMBERSHIP.length && DEFAULT_MEMBERSHIP.every((x) => v.includes(x)));

type FilterKey = Exclude<keyof Filters, "tagMode">;

/** The filter buttons, in row order. "Not tagged" comes last, behind More. */
const filterLabels: Record<FilterKey, string> = {
  tags: "Tags",
  notTags: "Not tagged",
  membership: "Membership",
  tier: "Tier",
  joined: "Joined",
};

const quickFilters: FilterKey[] = ["tags", "joined", "membership", "tier"];
/** Everything behind More. */
const moreFilters: FilterKey[] = ["notTags"];

const noFilters: Filters = {
  joined: { op: "between", from: "", to: "" },
  tags: [],
  tagMode: "any",
  notTags: [],
  membership: DEFAULT_MEMBERSHIP,
  tier: [],
};

type CheckKey = "membership" | "tier";

/**
 * Their tier as the Tier column and filter read it: the tier (or "No tier"), then "Gifted membership" when they pay for
 * one. A gifted membership sits beside a tier, like a tag, so a Supporter who gifts matches both.
 */
const tiersOf = (m: Member): string[] => [tierLabel(m), ...(hasGiftedMembership(m) ? [GIFTED_MEMBERSHIP] : [])];

/** The values one person has for a checkbox filter. */
function valuesOf(m: Member, key: CheckKey): string[] {
  if (key === "membership") return membershipsOf(m);
  return tiersOf(m);
}

/**
 * The Tier filter's values: the tiers in their order, any other tier someone has (a deleted one), "Gifted membership",
 * then "No tier".
 */
function tierValues(pool: Member[], offered: string[]): string[] {
  const gifted = [GIFTED_MEMBERSHIP];
  const known = offered.filter((n) => !gifted.includes(n));
  const others = [...new Set(pool.flatMap((m) => (m.tier ? [m.tier.name] : [])))].filter((n) => !known.includes(n) && !gifted.includes(n)).sort((a, b) => a.localeCompare(b));
  return [...known, ...others, ...gifted, NO_TIER];
}

const has = (value: string, query: string) => value.toLowerCase().includes(query.trim().toLowerCase());

function matches(m: Member, f: Filters, q: string) {
  if (q.trim() && !has(`${fullName(m)} ${m.email} ${m.tags.join(" ")}`, q)) return false;
  const shown = f.membership.length ? f.membership : DEFAULT_MEMBERSHIP;
  if (!membershipsOf(m).some((v) => shown.includes(v))) return false;
  if (f.tags.length) {
    const hasTag = (t: string) => m.tags.some((x) => x.toLowerCase() === t.toLowerCase());
    if (f.tagMode === "all" && !f.tags.every(hasTag)) return false;
    if (f.tagMode === "any" && !f.tags.some(hasTag)) return false;
  }
  if (f.notTags.length && f.notTags.some((t) => m.tags.some((x) => x.toLowerCase() === t.toLowerCase()))) return false;
  if (f.tier.length && !f.tier.some((t) => tiersOf(m).some((v) => v.toLowerCase() === t.toLowerCase()))) return false;
  if (!joinedMatches(f.joined, m.joinedAt)) return false;
  return true;
}

/** True when one filter differs from the default view. */
function isApplied(key: FilterKey, f: Filters) {
  if (key === "joined") return Boolean(f.joined.from || f.joined.to);
  if (key === "membership") return !isDefaultMembership(f.membership);
  return f[key].length > 0;
}

const filterCount = (f: Filters) =>
  [f.joined.from || f.joined.to, !isDefaultMembership(f.membership)].filter(Boolean).length + [f.tier].filter((v) => v.length).length + [f.tags, f.notTags].filter((v) => v.length).length;

/**
 * A checkbox list. Changes apply at once. Each count is how many people have that value among those who match the search and the
 * other filters (not this one), so the numbers follow what is on screen, and an option at 0 shows it would find no one.
 */
function CheckList({
  fieldKey,
  label,
  options,
  pool,
  filters,
  q,
  onApply,
  onCancel,
  onReset,
}: {
  fieldKey: CheckKey;
  label: string;
  options: { value: string; label: string }[];
  pool: Member[];
  filters: Filters;
  q: string;
  onApply: (values: string[]) => void;
  onCancel: () => void;
  onReset?: ResetAction;
}) {
  const [listRef, scrolls] = useScrolls<HTMLDivElement>();
  /* Ticking changes a draft; Apply commits it. */
  const [chosenValues, setChosenValues] = React.useState(filters[fieldKey] as string[]);
  const counts = React.useMemo(() => {
    /* Leave this filter out. For Membership that means everyone, since an empty Membership is the default view. */
    const rest = { ...filters, [fieldKey]: fieldKey === "membership" ? Object.keys(membershipLabels) : [] };
    const out = new Map<string, number>();
    for (const m of pool) {
      if (!matches(m, rest, q)) continue;
      for (const v of new Set(valuesOf(m, fieldKey))) out.set(v, (out.get(v) ?? 0) + 1);
    }
    return out;
  }, [pool, filters, fieldKey, q]);
  return (
    <FilterEditor role="group" aria-label={label}>
      <TagOptionList ref={listRef} data-scrolls={scrolls ? "" : undefined}>
        {options.map((o) => (
          <OptionRow key={o.value} onClick={toggleFromRow}>
            <OptionCheck>
              <Checkbox
                label={o.label}
                checked={chosenValues.includes(o.value)}
                onCheckedChange={(on) => setChosenValues((cur) => (on === true ? [...cur.filter((v) => v !== o.value), o.value] : cur.filter((v) => v !== o.value)))}
              />
            </OptionCheck>
            <OptionCount>{counts.get(o.value) ?? 0}</OptionCount>
          </OptionRow>
        ))}
        {!options.length && <OptionsNote>No answers yet</OptionsNote>}
      </TagOptionList>
      <StagedActions onReset={onReset} onCancel={onCancel} onApply={() => onApply(chosenValues)} overScroll={scrolls} />
    </FilterEditor>
  );
}

/**
 * Tags as a checkbox list in the filter's own popover: a search box (focused on open), then every tag in its colour with a count,
 * scrolling when long. Staged like the kit's column filter: ticking changes a draft; Apply commits it and closes, Cancel drops it.
 * Counts are people who match the search and the other filters, leaving this one out.
 */
function TagCheckList({
  fieldKey,
  label,
  options,
  colors,
  pool,
  filters,
  q,
  onApply,
  onCancel,
  onReset,
}: {
  fieldKey: "tags" | "notTags";
  label: string;
  options: string[];
  colors: Record<string, TagColor>;
  pool: Member[];
  filters: Filters;
  q: string;
  onApply: (tags: string[]) => void;
  onCancel: () => void;
  /** Back to the default; only offered while the filter is applied or was added from More. */
  onReset?: ResetAction;
}) {
  const [query, setQuery] = React.useState("");
  const [listRef, scrolls] = useScrolls<HTMLDivElement>();
  const [chosenTags, setChosenTags] = React.useState(filters[fieldKey]);
  const counts = React.useMemo(() => {
    const rest = { ...filters, [fieldKey]: [] };
    const out = new Map<string, number>();
    for (const m of pool) {
      if (!matches(m, rest, q)) continue;
      for (const t of m.tags) out.set(t, (out.get(t) ?? 0) + 1);
    }
    return out;
  }, [pool, filters, fieldKey, q]);
  /* The tags applied when the popover opened go first (fixed at open, so rows don't jump as you tick), then the rest by colour. */
  const [applied] = React.useState(() => new Set(filters[fieldKey]));
  const ordered = React.useMemo(() => {
    const sorted = sortTagNames(options, colors);
    return [...sorted.filter((t) => applied.has(t)), ...sorted.filter((t) => !applied.has(t))];
  }, [options, applied, colors]);
  const needle = query.trim().toLowerCase();
  const shown = needle ? ordered.filter((t) => t.toLowerCase().includes(needle)) : ordered;
  const apply = () => onApply(chosenTags);
  /* Enter ticks the first match; Enter again (or with nothing new to tick) applies. */
  const onSearchKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const first = needle ? shown[0] : undefined;
    if (first && !chosenTags.includes(first)) setChosenTags((cur) => [...cur, first]);
    else apply();
  };
  return (
    <>
      <SearchField
        aria-label="Search tags"
        placeholder="Search tags"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onSearch={setQuery}
        onKeyDown={onSearchKey}
        autoFocus
      />
      <TagOptionList ref={listRef} role="group" aria-label={label} data-scrolls={scrolls ? "" : undefined}>
        {shown.map((t) => (
          <OptionRow key={t} onClick={toggleFromRow}>
            <OptionCheck>
              <Checkbox
                label={<Tag color={colors[t]}>{t}</Tag>}
                checked={chosenTags.includes(t)}
                onCheckedChange={(on) => setChosenTags((cur) => (on === true ? [...cur.filter((x) => x !== t), t] : cur.filter((x) => x !== t)))}
              />
            </OptionCheck>
            <OptionCount>{counts.get(t) ?? 0}</OptionCount>
          </OptionRow>
        ))}
        {!shown.length && <OptionsNote role="status">{options.length ? "No tags match" : "No tags yet"}</OptionsNote>}
      </TagOptionList>
      <StagedActions onReset={onReset} onCancel={onCancel} onApply={apply} overScroll={scrolls} />
    </>
  );
}

type ResetAction = { label: string; run: () => void };

/**
 * Whether a list is taller than its box (so it scrolls): measured, since long answers wrap and a row count can't tell.
 * Re-checks when the box resizes or its rows change (a search narrows the list).
 */
function useScrolls<T extends HTMLElement>(): [(el: T | null) => (() => void) | undefined, boolean] {
  const [scrolls, setScrolls] = React.useState(false);
  const ref = React.useCallback((el: T | null) => {
    if (!el) return undefined;
    const check = () => setScrolls(el.scrollHeight > el.clientHeight + 1);
    check();
    const resize = new ResizeObserver(check);
    resize.observe(el);
    const rows = new MutationObserver(check);
    rows.observe(el, { childList: true, subtree: true });
    return () => {
      resize.disconnect();
      rows.disconnect();
    };
  }, []);
  return [ref, scrolls];
}

/**
 * The foot of every filter popover: Cancel on the far left and Apply on the right. When there's something to
 * reset, Reset takes Cancel's place (PM, 24 Nov: three buttons don't fit); Escape or a click outside still cancels.
 */
function StagedActions({
  onReset,
  onCancel,
  onApply,
  overScroll = false,
}: {
  onReset?: ResetAction;
  onCancel: () => void;
  onApply: () => void;
  /** The list above scrolls: lift the footer with a shadow. Lists that fit, and the date picker, get none. */
  overScroll?: boolean;
}) {
  return (
    <FilterActions data-over-scroll={overScroll ? "" : undefined}>
      {!onReset && <CancelButton $size="sm" onClick={onCancel} />}
      {onReset && (
        <Button type="button" $variant="secondary" $size="sm" onClick={onReset.run}>
          {onReset.label}
        </Button>
      )}
      <Button type="button" $size="sm" onClick={onApply}>
        Apply
      </Button>
    </FilterActions>
  );
}

/** The Joined filter, staged like the tag filters: the button only changes when Apply is pressed. */
function JoinedEditor({
  initial,
  onApply,
  onCancel,
  onReset,
}: {
  initial: DateRule;
  onApply: (rule: DateRule) => void;
  onCancel: () => void;
  onReset?: ResetAction;
}) {
  const [rule, setRule] = React.useState(initial);
  return (
    <>
      <DateRuleEditor label="Joined" value={rule} onValueChange={setRule} />
      <StagedActions onReset={onReset} onCancel={onCancel} onApply={() => onApply(rule)} />
    </>
  );
}

/** A click anywhere on an option row ticks its box. Clicks on the box or its label already do, so they're left alone. */
function toggleFromRow(e: React.MouseEvent<HTMLElement>) {
  const target = e.target as HTMLElement;
  if (target.closest("button, label")) return;
  e.currentTarget.querySelector<HTMLButtonElement>('button[role="checkbox"]')?.click();
}

/* ---------- columns ---------- */

/** The columns the Columns menu can show or hide, in table order. Only Name is always there. */
type OptionalColumn = "email" | "tags" | "value" | "tier" | "joined" | "emailed" | "referred";

const allOptionalColumns: [OptionalColumn, string][] = [
  ["email", "Email"],
  ["tags", "Tags"],
  ["value", "Lifetime contribution"],
  ["tier", "Tier"],
  ["joined", "Joined"],
  ["emailed", "Last emailed"],
  ["referred", "Referred by"],
];
/* Real data has no per-person "last emailed" date yet (docs/launch/gaps/people.md), so that column is hidden. */
const optionalColumns = DEMO_DATA ? allOptionalColumns : allOptionalColumns.filter(([key]) => key !== "emailed");

const DEFAULT_COLUMNS: OptionalColumn[] = ["email", "tags", "value"];
/** This browser's column choice. Saved per browser only; the page works the same without it. */
const COLUMNS_KEY = "sdc.memberDirectory.columns";

const COLUMNS_EVENT = "sdc-columns-change";

/** The saved choice as stored text, or null. Server render and first paint read null, so they match. */
function readColumnsRaw(): string | null {
  try {
    return window.localStorage.getItem(COLUMNS_KEY);
  } catch {
    return null;
  }
}

function parseColumns(raw: string | null): Set<OptionalColumn> {
  if (!raw) return new Set(DEFAULT_COLUMNS);
  try {
    const keys = optionalColumns.map(([k]) => k);
    const parsed = JSON.parse(raw) as unknown[] | { v: 2; columns: unknown[] };
    /* A list saved before Email could be hidden is the old format: Email was always shown then, so keep it. */
    const list = Array.isArray(parsed) ? [...parsed, "email"] : parsed.columns;
    return new Set(list.filter((k): k is OptionalColumn => keys.includes(k as OptionalColumn)));
  } catch {
    return new Set(DEFAULT_COLUMNS);
  }
}

function subscribeColumns(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(COLUMNS_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(COLUMNS_EVENT, onChange);
  };
}

function saveColumns(shown: Set<OptionalColumn>) {
  try {
    window.localStorage.setItem(COLUMNS_KEY, JSON.stringify({ v: 2, columns: [...shown] }));
  } catch {
    /* Storage blocked or full: the choice just isn't remembered. */
  }
  window.dispatchEvent(new Event(COLUMNS_EVENT));
}

/** This browser's column widths in px, by column key. Saved per browser only, like the column choice. */
const COLUMN_WIDTHS_KEY = "sdc.memberDirectory.columnWidths";

/** The saved widths as stored text, or null. Server render and first paint read null, so they match. */
function readColumnWidthsRaw(): string | null {
  try {
    return window.localStorage.getItem(COLUMN_WIDTHS_KEY);
  } catch {
    return null;
  }
}

function parseColumnWidths(raw: string | null): Record<string, number> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as { v?: number; widths?: Record<string, unknown> };
    const out: Record<string, number> = {};
    for (const [key, px] of Object.entries(parsed.widths ?? {})) {
      if (typeof px === "number" && Number.isFinite(px) && px > 0) out[key] = Math.round(px);
    }
    return out;
  } catch {
    return {};
  }
}

function saveColumnWidths(widths: Record<string, number>) {
  try {
    window.localStorage.setItem(COLUMN_WIDTHS_KEY, JSON.stringify({ v: 1, widths }));
  } catch {
    /* Storage blocked or full: the widths just aren't remembered. */
  }
  window.dispatchEvent(new Event(COLUMNS_EVENT));
}

/** What a column sorts by. Blank values always sort last. */
function sortValue(m: Member, key: string): string | number {
  switch (key) {
    case "name":
      return fullName(m).toLowerCase();
    case "email":
      return m.email.toLowerCase();
    case "value":
      return totalPaid(m);
    case "tier":
      /* People without a tier sort last, like other blanks. */
      return (m.tier?.name ?? "").toLowerCase();
    case "joined":
      return m.joinedAt;
    case "emailed":
      return lastEmailedAt(m) ?? "";
    case "referred":
      return (m.referredBy ?? "").toLowerCase();
    default:
      return fullName(m).toLowerCase();
  }
}

/**
 * The CSV columns for the table as shown, then whether they are subscribed and (demo only: real data has no cancelled
 * memberships yet, docs/launch/gaps/people.md) when they cancelled.
 */
function csvColumns(shown: Set<OptionalColumn>): { label: string; value: (m: Member) => string | number }[] {
  return [
    { label: "First name", value: (m) => m.firstName },
    { label: "Last name", value: (m) => m.lastName },
    { label: "Email", value: (m) => m.email },
    ...(shown.has("tags") ? [{ label: "Tags", value: (m: Member) => m.tags.join("; ") }] : []),
    ...(shown.has("value") ? [{ label: "Lifetime contribution", value: (m: Member) => totalPaid(m) }] : []),
    ...(shown.has("joined") ? [{ label: "Joined", value: (m: Member) => m.joinedAt }] : []),
    ...(shown.has("emailed") ? [{ label: "Last emailed", value: (m: Member) => lastEmailedAt(m) ?? "" }] : []),
    ...(shown.has("referred") ? [{ label: "Referred by", value: (m: Member) => m.referredBy ?? "" }] : []),
    /* Always in the spreadsheet, shown or not: finance reads it (PM, 27 Nov). */
    { label: "Tier", value: (m) => tierLabel(m) },
    { label: "Subscribed", value: (m) => (m.subscribed ? "Yes" : "No") },
    { label: "Cancelled", value: (m) => m.cancelledAt ?? "" },
  ];
}

/** The people as a spreadsheet, through the shared writer (guards formula-like text, keeps numbers as numbers). */
function peopleCsv(rows: Member[], shown: Set<OptionalColumn>) {
  const cols = csvColumns(shown);
  return toCsv([cols.map((c) => c.label), ...rows.map((m) => cols.map((c) => c.value(m)))]);
}

/** Who a toast names: their full name, or their email when the name is missing. */
const nameOf = (m: Member) => fullName(m) || m.email || "1 person";

/** One person by name, several by count: "Priya Shah", "4 people". */
const whom = (people: Member[]) => (people.length === 1 ? nameOf(people[0]) : plural(people.length, "person", "people"));

/** An amount in Canadian dollars with cents, as the toasts and payment confirmation show it: "$25.00". */
const cad = (n: number) => new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(n);

/** A recorded payment as the server takes it back (Undo). */
const manualInput = (p: Payment): ManualPaymentInput => ({
  amount: p.amount,
  date: p.date,
  method: p.method as ManualMethod,
  tierId: p.tier?.id ?? null,
  note: p.note ?? "",
});

/* ---------- state lab: demo data for the edge cases ---------- */

/** Copies of the demo people, each with its own id and email, until there are at least `count`. */
function manyMembers(base: Member[], count: number): Member[] {
  if (!base.length) return base;
  const out: Member[] = [];
  for (let k = 0; out.length < count; k++) {
    for (const m of base) out.push(k === 0 ? m : { ...m, id: `${m.id}-copy${k}`, email: `copy${k}.${m.email}` });
  }
  return out;
}

const LONG_NAME = "Maria-Magdalena Fernandez-Wolkowitz-Anderson the Third";
const LONG_EMAIL = "maria-magdalena.fernandez-wolkowitz-anderson.the-third@a-very-long-community-organisation-name.example.org";
const LONG_TAG = "Volunteers who help with the Saturday morning community garden and seed library";

function longMembers(base: Member[]): Member[] {
  return base.map((m, i) => ({
    ...m,
    firstName: i % 2 ? m.firstName : LONG_NAME,
    email: `${i}.${LONG_EMAIL}`,
    tags: i % 3 ? m.tags : [...m.tags, LONG_TAG],
  }));
}

/** Every third person has no name (their email stands in), every fourth other person has no email. */
function partialMembers(base: Member[]): Member[] {
  return base.map((m, i) => (i % 3 === 0 ? { ...m, firstName: "", lastName: "" } : i % 4 === 0 ? { ...m, email: "" } : m));
}

/* ---------- page ---------- */

/* Everyone's light row data arrives once, so search, filters, sort, Select all and Export cover the whole list; the page only limits
   how many rows render. If the list grows past a few thousand people, server-side paging takes over. */
const PAGE_SIZE = 50;
/** How long a page "loads" while Slow loading is on (ms): one full pass of the Table's progress line (5 x --duration-slow), so it never reads as cut short. */
const PAGE_LOAD_FOR = 1200;
/** Slow loading: how long applying a filter "updates" the list (ms), the same one pass of the progress line. */
const FILTER_APPLY_FOR = 1200;

type DialogState =
  | { kind: "add" }
  | { kind: "import" }
  | { kind: "details" }
  | { kind: "payment"; payment?: Payment }
  | { kind: "deletePayment"; payment: Payment }
  | { kind: "deletePerson" }
  | { kind: "deleteMany"; people: Member[] }
  /* `skipped`: selected people the action wouldn't change (already unsubscribed, already cancelled). */
  | { kind: "unsubscribe"; people: Member[]; skipped: number }
  | { kind: "cancel"; people: Member[]; skipped: number }
  | null;

let seq = 1000;
const newId = (p: string) => `${p}${++seq}`;

/** What a failed save says. The change is already put back on screen. */
const SAVE_FAILED = "Couldn't save. Try again in a moment.";

/** People per bulk unsubscribe or delete call; the actions refuse more (MAX_BULK in features/members/actions.ts). */
const BULK_BATCH = 200;

/** Tag colours by name: the stored tags, plus any tag a person has that the tag list didn't return. */
function colorsFrom(initial: PeopleInitial): Record<string, TagColor> {
  const out: Record<string, TagColor> = {};
  for (const m of initial.members ?? []) for (const t of m.tags) out[t] = undefined;
  for (const t of initial.tags ?? []) out[t.name] = tagColorOf(t.color);
  return out;
}

const withoutId = <T,>(record: Record<string, T>, id: string) => Object.fromEntries(Object.entries(record).filter(([k]) => k !== id));

/**
 * `initial` is the real data, read by page.tsx. Without it (NEXT_PUBLIC_DEMO_DATA=1) the screen runs on the demo
 * people and the State lab.
 */
export function MemberDirectory({ initial }: { initial?: PeopleInitial } = {}) {
  return (
    <AppToastProvider>
      <Directory initial={initial} />
    </AppToastProvider>
  );
}

function Directory({ initial }: { initial?: PeopleInitial }) {
  const { toast } = useToast();
  const real = initial !== undefined;
  /* Today in Waterloo Region: from the request with real data (page.tsx), the demo's fixed day otherwise. */
  const today = initial?.today ?? TODAY;
  const lab = useStateLab({
    data: [
      {
        id: "tag-filter-failed",
        label: "Couldn't load tags",
        description: "The Tags filter can't load its options. Show the error in place of the picker; the other filters work.",
      },
    ],
    /* Not found: the app's own 404 page covers it. */
    notApplicable: ["readOnly", "staleData", "notFound"],
  });
  const load = useLabLoad(lab);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  /* The view in the URL (search, filters, sort, page), read once on load. Later changes are written back, not read again. */
  const [fromUrl] = React.useState(() =>
    readView(
      searchParams,
      { tags: [], membership: membershipOptions.map((value) => ({ value, label: value })), tier: [] },
      ["name", ...parseColumns(readColumnsRaw())],
    ),
  );
  const [members, setMembers] = React.useState<Member[]>(initial ? (initial.members ?? []) : demoMembers);
  const undoable = useUndoableUpdate(setMembers, lab.undoExpired, () => {
    toast({ title: SAVE_FAILED, tone: "danger" });
    router.refresh();
  });
  const [tagColors, setTagColors] = React.useState<Record<string, TagColor>>(() =>
    initial ? colorsFrom(initial) : Object.fromEntries(demoTags.map((t) => [t.name, t.color])),
  );
  /*
   * Tag edits in the sheet are one editing session: nothing is saved or logged until it commits (Save tags, the sheet
   * closing or moving to someone else, or the tab being hidden or closed). Escape doesn't commit: it puts the tags back
   * as they were, so the session ends with nothing to save. On commit the net change is saved once, Activity gets one line per tag actually added or removed (a tag added and removed again leaves no
   * trace), and one Undo covers it all. `before` is the row as saved, `tags` what the admin has set since.
   */
  const tagSession = React.useRef<{ id: string; before: Member; tags: string[] } | null>(null);
  /** Tag saves sent and not yet answered, so closing the tab can warn while one is in flight. */
  const tagSavesInFlight = React.useRef(0);
  /** Real data: each person's note saves so far, so a failure only acts if no newer save started since. */
  const noteSaves = React.useRef(new Map<string, number>());
  /** Real data: people being deleted. Closing their panel mustn't save a note being typed for them. */
  const deleting = React.useRef(new Set<string>());
  /*
   * Real data: a fresh read from the server (after any save, or Try again) replaces the list. The open tag session's
   * unsaved changes go back on top of the fresh row, and the fresh row becomes the session's `before`, so the change
   * still saves (and is logged) once when the session commits.
   */
  const [seenInitial, setSeenInitial] = React.useState(initial);
  if (initial && initial !== seenInitial) {
    setSeenInitial(initial);
    let fresh = initial.members ?? [];
    let pendingTags: string[] = [];
    /* Rebasing is idempotent, so a replayed render rebases onto the same row with the same result. */
    const session = tagSession.current;
    if (session && initial.members) {
      const server = fresh.find((m) => m.id === session.id);
      if (!server) {
        /* They're gone from the list: nothing left to save. */
        tagSession.current = null;
      } else {
        const dropped = (t: string) => session.before.tags.includes(t) && !session.tags.includes(t);
        const added = (t: string) => !session.before.tags.includes(t) && session.tags.includes(t);
        const tags = [
          ...session.tags.filter((t) => added(t) || server.tags.includes(t)),
          ...server.tags.filter((t) => !session.tags.includes(t) && !dropped(t)),
        ];
        tagSession.current = { id: session.id, before: server, tags };
        pendingTags = tags;
        fresh = fresh.map((m) => (m.id === session.id ? { ...m, tags } : m));
      }
    }
    setMembers(fresh);
    setTagColors({ ...Object.fromEntries(pendingTags.map((t) => [t, undefined])), ...colorsFrom(initial) });
  }
  /* Tag ids by lower-cased name, for the actions. Tags made or renamed here since the last read are added as they happen. */
  const madeTagIds = React.useRef(new Map<string, string>());
  const storedTagIds = React.useMemo(() => new Map((initial?.tags ?? []).map((t) => [t.name.toLowerCase(), t.id])), [initial]);
  const idOfTag = (name: string) => madeTagIds.current.get(name.toLowerCase()) ?? storedTagIds.get(name.toLowerCase());
  /** The tag's id, creating the tag first when it's new (create_tag returns the existing one for a name in use). */
  async function tagIdFor(name: string): Promise<string | null> {
    const known = idOfTag(name);
    if (known) return known;
    const made = await createTag(name).catch(() => null);
    if (made?.status !== "success" || !made.data) return null;
    madeTagIds.current.set(name.toLowerCase(), made.data.tagId);
    return made.data.tagId;
  }
  /** Adds and removes tags on the server: [tag name, person ids] pairs. */
  async function saveTagChanges(add: [string, string[]][], remove: [string, string[]][]): Promise<ActionState> {
    for (const [name, ids] of add) {
      if (!ids.length) continue;
      const id = await tagIdFor(name);
      if (!id) return { status: "error" };
      const result = await tagMembers(id, ids);
      if (result.status === "error") return { status: "error" };
    }
    for (const [name, ids] of remove) {
      const id = idOfTag(name);
      if (!ids.length || !id) continue;
      const result = await untagMembers(id, ids);
      if (result.status === "error") return { status: "error" };
    }
    return { status: "success" };
  }
  /* Saves run one after another, so two quick changes to the same person reach the server in order. */
  const queue = React.useRef<Promise<unknown>>(Promise.resolve());
  /**
   * Real data: runs a save after the screen already shows it. If it fails, the snapshot goes back on screen and an
   * error toast says so. Resolves true when it saved.
   */
  function commit(snap: Snapshot | null, work: () => Promise<{ status: string }>): Promise<boolean> {
    const run = queue.current.then(async () => {
      const result = await work().catch(() => ({ status: "error" }));
      if (result.status !== "error") return true;
      if (snap) setMembers((list) => restore(list, snap));
      toast({ title: SAVE_FAILED, tone: "danger" });
      return false;
    });
    queue.current = run;
    return run;
  }
  /**
   * Real data: a bulk unsubscribe or cancel, already on screen, sent BULK_BATCH people per call, one call after another.
   * It stops at the first failure. People in batches never sent go back on screen; the rest is read again from the
   * server, because a call that failed or timed out may still have changed some of its people. Resolves true when
   * every batch saved.
   */
  function commitInBatches(ids: string[], snap: Snapshot, send: (batch: string[]) => Promise<{ status: string }>): Promise<boolean> {
    const run = queue.current.then(async () => {
      for (let i = 0; i < ids.length; i += BULK_BATCH) {
        const result = await send(ids.slice(i, i + BULK_BATCH)).catch(() => ({ status: "error" }));
        if (result.status !== "error") continue;
        const unsent = new Set(ids.slice(i + BULK_BATCH));
        if (unsent.size) setMembers((list) => restore(list, { before: snap.before.filter((b) => unsent.has(b.member.id)) }));
        router.refresh();
        toast({ title: SAVE_FAILED, tone: "danger" });
        return false;
      }
      return true;
    });
    queue.current = run;
    return run;
  }
  const [q, setQ] = React.useState(fromUrl.q);
  /* The list follows the typed text after a short search and keeps the previous results meanwhile; typing stays instant. */
  const search = useLabDeferred(q, lab.slowLoading ? SLOW_SEARCH_FOR : SEARCH_FOR);
  /* Operators typed into the box (tag:, membership:, ...) are not search words; only the rest filters the list. */
  const sq = plainSearch(search.value);
  const [filters, setFilters] = React.useState<Filters>(() => ({ ...noFilters, ...fromUrl.filters }) as Filters);
  /* The list follows the filters after a short "update" while Slow loading is on, keeping the previous rows meanwhile. */
  const applied = useLabDeferred(filters, lab.slowLoading ? FILTER_APPLY_FOR : 0);
  const appliedFilters = lab.slowLoading ? applied.value : filters;
  const filterPending = lab.slowLoading && applied.pending;
  /** Filters chosen from More that have no value yet: they already show as a button, so their editor has somewhere to open. */
  const [pinned, setPinned] = React.useState<FilterKey[]>([]);
  const triggers = React.useRef<Partial<Record<FilterKey, HTMLButtonElement | null>>>({});
  const moreButton = React.useRef<HTMLButtonElement>(null);
  /* Add person and the import open without a dialog trigger, so focus is put back on the button that opened them. */
  const dialogOpener = React.useRef<HTMLElement | null>(null);
  const addMenuButton = React.useRef<HTMLButtonElement>(null);
  const openAdd = (event: React.MouseEvent<HTMLElement>) => {
    dialogOpener.current = event.currentTarget;
    setDialog({ kind: "add" });
  };
  const [openFilter, setOpenFilter] = React.useState<FilterKey | null>(null);
  const justPicked = React.useRef<FilterKey | null>(null);
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [sort, setSort] = React.useState<TableSort>(fromUrl.sort ?? { key: "name", direction: "asc" });
  /* The open person is in the URL (?person=<id>), so a link from Notifications, Payments or search opens them. */
  const [openId, setOpenId] = React.useState<string | null>(() => searchParams.get("person"));
  /* Someone the server already had but this list didn't show yet: opened once the fresh read brings them. */
  const [openWhenListed, setOpenWhenListed] = React.useState<string | null>(null);
  if (openWhenListed && members.some((m) => m.id === openWhenListed)) {
    setOpenWhenListed(null);
    setOpenId(openWhenListed);
  }
  const urlPerson = searchParams.get("person");
  const [seenUrlPerson, setSeenUrlPerson] = React.useState(urlPerson);
  if (urlPerson !== seenUrlPerson) {
    /* A link to someone while the page is already open (search, a notification). Its search comes with it. */
    setSeenUrlPerson(urlPerson);
    if (urlPerson && urlPerson !== openId) {
      setOpenId(urlPerson);
      const urlQ = searchParams.get("q");
      if (urlQ !== null) setQ(urlQ);
    } else if (!urlPerson && openId && openId === seenUrlPerson) {
      /* The URL lost the person it had (Back, or People in the sidebar): the panel closes with it. Someone opened
         since then, whose URL write hasn't landed yet, stays open. */
      setOpenId(null);
    }
  }
  const membersRef = React.useRef(members);
  React.useEffect(() => {
    membersRef.current = members;
  });
  /** Commits the tag editing session (declared above, with the fresh-read rebase). */
  const flushTagSession = () => {
    const session = tagSession.current;
    tagSession.current = null;
    if (!session) return;
    const { id, before } = session;
    const back = (from: string[], to: string[]) => from.filter((t) => !to.includes(t)).map((t): [string, string[]] => [t, [id]]);
    const added = back(session.tags, before.tags);
    const removed = back(before.tags, session.tags);
    /* Without a reorder, the tags kept stay in their order and the new ones follow. */
    const unmoved = [...before.tags.filter((t) => session.tags.includes(t)), ...added.map(([t]) => t)];
    const reordered = real && session.tags.some((t, i) => t !== unmoved[i]);
    if (!added.length && !removed.length && !reordered) return;
    const index = membersRef.current.findIndex((m) => m.id === id);
    if (index < 0) return;
    const snap: Snapshot = { before: [{ member: before, index }] };
    const title = `Updated ${nameOf(before)}'s tags`;
    const restored = `Restored ${nameOf(before)}'s tags`;
    if (!real) {
      /* Demo: the saved change, one Activity line for the whole save. */
      const line: ActivityItem = { id: newId("a"), kind: "tag", title: tagLine(added.map(([t]) => t), removed.map(([t]) => t)), at: today, detail: "By Suhanya" };
      update(id, (m) => ({ ...m, activity: [line, ...m.activity] }));
      return void undoable(title, snap, restored);
    }
    /* Real data: the server writes the activity rows; the panel reads them again once it has saved. */
    const saveOrder = (tags: string[]) => setMemberTagOrder(id, tags.flatMap((t) => idOfTag(t) ?? []));
    const save = async (): Promise<{ status: string }> => {
      const changed: { status: string } = added.length || removed.length ? await saveTagChanges(added, removed) : { status: "success" };
      return changed.status === "error" || !reordered ? changed : saveOrder(session.tags);
    };
    const undo = async (): Promise<{ status: string }> => {
      const changed = await saveTagChanges(removed, added);
      /* A tag put back is a new row, last in line: the order they had goes back with it. */
      return changed.status === "error" || !(reordered || removed.length) ? changed : saveOrder(before.tags);
    };
    tagSavesInFlight.current += 1;
    void commit(snap, save).then((ok) => {
      tagSavesInFlight.current -= 1;
      /* A new order alone is saved quietly, as on the demo: no Activity line and no toast. */
      if (!ok || (!added.length && !removed.length)) return;
      void fetchDetail(id);
      undoable(title, snap, restored, undefined, undo);
    });
  };
  const flushTags = React.useRef(flushTagSession);
  React.useEffect(() => {
    flushTags.current = flushTagSession;
  });
  React.useEffect(() => () => flushTags.current(), [openId]);
  /*
   * Reloading, closing or leaving the tab commits the session too. A save is a server call that may not finish once
   * the page goes away, so with real data the browser's leave-page warning shows while a tag save is unsaved or in flight.
   */
  React.useEffect(() => {
    const flush = () => flushTags.current();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      flush();
      if (!real || tagSavesInFlight.current === 0) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [real]);
  const [dialog, setDialog] = React.useState<DialogState>(null);
  /** The optional columns on show. Kept for the session. */
  const columnsRaw = React.useSyncExternalStore(subscribeColumns, readColumnsRaw, () => null);
  const shown = React.useMemo(() => parseColumns(columnsRaw), [columnsRaw]);
  /** Column widths people dragged or auto-fitted, kept per browser. */
  const columnWidthsRaw = React.useSyncExternalStore(subscribeColumns, readColumnWidthsRaw, () => null);
  const columnWidths = React.useMemo(() => parseColumnWidths(columnWidthsRaw), [columnWidthsRaw]);

  /* Retry can only hide a lab error locally (the flags live in the URL). Switching a flag off starts it over. */
  const [retried, setRetried] = React.useState({ list: false, tags: false, signedIn: false });
  const flags = { list: lab.loadFailed || lab.sectionFailed, tags: lab.is("tag-filter-failed"), session: lab.sessionExpired };
  const [prevFlags, setPrevFlags] = React.useState(flags);
  if (prevFlags.list !== flags.list || prevFlags.tags !== flags.tags || prevFlags.session !== flags.session) {
    setPrevFlags(flags);
    setRetried((r) => ({ list: flags.list ? r.list : false, tags: flags.tags ? r.tags : false, signedIn: flags.session ? r.signedIn : false }));
  }
  /* Real data: the list or the tags failed to load on the server; Try again reads the page again. */
  const realListFailed = real && initial.members === null;
  const realTagsFailed = real && initial.tags === null;
  const listFailed = (flags.list && !retried.list) || realListFailed;
  const tagsFailed = (flags.tags && !retried.tags) || realTagsFailed;
  const signedOut = lab.sessionExpired && !retried.signedIn;

  const wasReconnecting = React.useRef(false);
  React.useEffect(() => {
    if (wasReconnecting.current && !lab.reconnecting) toast({ title: "Back online" });
    wasReconnecting.current = lab.reconnecting;
  }, [lab.reconnecting, toast]);

  /** What the list holds: the demo people, reshaped by the lab's data states. */
  const pool = React.useMemo(() => {
    if (lab.empty) return [];
    let list = members;
    if (lab.partialData) list = partialMembers(list);
    if (lab.longText) list = longMembers(list);
    if (lab.manyItems) list = manyMembers(list, 520);
    if (lab.singleItem) list = list.slice(0, 1);
    return list;
  }, [members, lab.empty, lab.partialData, lab.longText, lab.manyItems, lab.singleItem]);
  const noPeople = pool.length === 0;
  /** The title counts the default view: subscribed members. Unsubscribed and cancelled people are not counted. */
  const memberCount = React.useMemo(() => pool.filter((m) => membershipOf(m) === "subscribed").length, [pool]);
  const offeredTiers = initial ? initial.tiers : demoTiers;
  const tierOptions = React.useMemo(() => tierValues(pool, (offeredTiers ?? []).map((t) => t.name)), [pool, offeredTiers]);
  const allTags = lab.longText ? Array.from(new Set([...Object.keys(tagColors), ...pool.flatMap((m) => m.tags)])) : Object.keys(tagColors);
  const openRow = pool.find((m) => m.id === openId) ?? null;
  /* Real data: the panel's activity, note and payments are read when it opens (loadPerson). */
  const [details, setDetails] = React.useState<Record<string, PersonDetail>>({});
  const [detailFailed, setDetailFailed] = React.useState<Record<string, true>>({});
  /* A note whose save failed, by person: the panel opens its editor again with this text. */
  const [noteDrafts, setNoteDrafts] = React.useState<Record<string, string>>({});
  /* The read in flight for each person, and who needs one more read after it (a save landed while it ran). */
  const fetching = React.useRef(new Map<string, Promise<void>>());
  const fetchAgain = React.useRef(new Set<string>());
  const applyDetail = React.useCallback(
    (id: string, result: ActionState<PersonDetail | null>) => {
      if (result.status === "error") return setDetailFailed((f) => ({ ...f, [id]: true }));
      setDetailFailed((f) => withoutId(f, id));
      /* Not a member any more: the list's next read drops them. */
      if (result.data) setDetails((d) => ({ ...d, [id]: result.data! }));
      else router.refresh();
    },
    [router],
  );
  const fetchDetail = React.useCallback(
    (id: string): Promise<void> => {
      /* A read already running may have started before the latest save: queue one more read after it, not a second at once. */
      const running = fetching.current.get(id);
      if (running) {
        fetchAgain.current.add(id);
        return running;
      }
      const read = (): Promise<void> =>
        loadPerson(id)
          .catch((): ActionState<PersonDetail | null> => ({ status: "error" }))
          .then((result) => {
            /* Superseded: skip this result and read again, so the panel ends on the newest data. */
            if (fetchAgain.current.delete(id)) return read();
            fetching.current.delete(id);
            applyDetail(id, result);
          });
      const run = read();
      fetching.current.set(id, run);
      return run;
    },
    [applyDetail],
  );
  const needsDetail = real && openRow && !details[openRow.id] && !detailFailed[openRow.id] ? openRow.id : null;
  React.useEffect(() => {
    if (needsDetail) void fetchDetail(needsDetail);
  }, [needsDetail, fetchDetail]);
  const open = React.useMemo(
    () => (openRow && real && details[openRow.id] ? withDetail(openRow, details[openRow.id]) : openRow),
    [openRow, real, details],
  );
  /* The link named someone who isn't on the list. Only once the list has loaded: a failed list isn't a missing person. */
  const openMissing = Boolean(openId) && !openRow && !load.loading && !listFailed && !(lab.loadFailed && !retried.list);
  /* What can be typed after tag:, membership:, tier: and so on in the search box. */
  const vocab: Vocabulary = {
    tags: allTags,
    membership: membershipOptions.map((value) => ({ value, label: membershipLabels[value] })),
    tier: tierOptions,
  };

  const rows = React.useMemo(() => {
    const list = pool.filter((m) => matches(m, appliedFilters, sq));
    const dir = sort.direction === "asc" ? 1 : -1;
    return list.sort((a, b) => {
      const ka = sortValue(a, sort.key);
      const kb = sortValue(b, sort.key);
      if ((ka === "") !== (kb === "")) return ka === "" ? 1 : -1;
      return ka < kb ? -dir : ka > kb ? dir : 0;
    });
  }, [pool, appliedFilters, sq, sort]);

  /* What the chips and the results line show: the latest filters and count, but frozen while a filter editor is open. */
  const live = { filters, applied: appliedFilters, n: rows.length, term: sq.trim() };
  const [settled, setSettled] = React.useState(live);
  if (openFilter === null && (settled.filters !== live.filters || settled.applied !== live.applied || settled.n !== live.n || settled.term !== live.term)) {
    setSettled(live);
  }

  /* Paging. `pageState` is the page asked for; `shownPage` is the one on screen, which trails it while a page "loads" (Slow loading). */
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const [pageState, setPageState] = React.useState(fromUrl.page ?? 1);
  const page = Math.min(pageState, pageCount);
  const [shownPage, setShownPage] = React.useState(1);
  const [openSynced, setOpenSynced] = React.useState<string | null>(null);
  const resetKey = `${sq}\u0000${JSON.stringify(appliedFilters)}\u0000${sort.key}${sort.direction}`;
  /* Starts as the first key, so a page restored from the URL isn't reset on load. */
  const [prevResetKey, setPrevResetKey] = React.useState(resetKey);
  if (prevResetKey !== resetKey) {
    /* New search, filters or sort: back to the first page. */
    setPrevResetKey(resetKey);
    setPageState(1);
  }
  if (openSynced !== openId) {
    /* The sheet moved to someone (stepping, or a new member): show the page they're on. */
    setOpenSynced(openId);
    const at = openId ? rows.findIndex((m) => m.id === openId) : -1;
    if (at >= 0) setPageState(Math.floor(at / PAGE_SIZE) + 1);
  }
  /* A page change is a request: with Slow loading on, the previous rows stay until it lands. The open sheet skips the wait. */
  if (shownPage !== page && (!lab.slowLoading || openId)) setShownPage(page);
  React.useEffect(() => {
    if (!lab.slowLoading || openId || shownPage === page) return;
    const timer = window.setTimeout(() => setShownPage(page), PAGE_LOAD_FOR);
    return () => window.clearTimeout(timer);
  }, [lab.slowLoading, openId, shownPage, page]);
  const visiblePage = Math.min(shownPage, pageCount);
  const pageRows = React.useMemo(() => rows.slice((visiblePage - 1) * PAGE_SIZE, visiblePage * PAGE_SIZE), [rows, visiblePage]);
  const pageLoading = shownPage !== page;

  /* The view lives in the URL (src/lib/links.ts): search, filters, sort and page, defaults left out, written with replace
     (no history entry per change); typing waits for a pause, everything else is written at once. With a panel open the
     URL is only ?person=<id>, so a shared link means that person; the view stays in memory and comes back on close.
     Anything else in the URL (the State lab) is kept. */
  const urlView = React.useRef({ q: "", filters, sort, page, person: openId });
  React.useEffect(() => {
    urlView.current = { q: plainSearch(q), filters, sort, page, person: openId };
  });
  /** The panel was opened from the list in this tab, with a history entry of its own: closing it goes Back to the list's URL. */
  const pushedPanel = React.useRef<PanelEntry | null>(null);
  /** Closing went Back; nothing is written until the list's URL is showing again. */
  const awaitingBack = React.useRef(false);
  const writeUrl = React.useCallback(() => {
    if (awaitingBack.current) return;
    const params = new URLSearchParams(window.location.search);
    /* Opening the panel adds a history entry, so Back closes it. Stepping to someone else doesn't. */
    const opening = Boolean(urlView.current.person) && !params.get("person");
    writeView(params, urlView.current, (v) => isDefaultMembership(v as Membership[]));
    const href = withQuery(pathname, params);
    if (href === withQuery(pathname, new URLSearchParams(window.location.search))) return;
    if (opening) {
      pushedPanel.current = openPanelEntry();
      router.push(href, { scroll: false });
    } else router.replace(href, { scroll: false });
  }, [router, pathname]);
  React.useEffect(() => {
    writeUrl();
  }, [filters, sort, page, openId, writeUrl]);
  React.useEffect(() => {
    const timer = window.setTimeout(writeUrl, 300);
    return () => window.clearTimeout(timer);
  }, [q, writeUrl]);
  React.useEffect(() => {
    if (urlPerson) return;
    /* Back (ours or the browser's) reached the list's URL: write anything that changed while the panel was open. */
    pushedPanel.current = null;
    if (!awaitingBack.current) return;
    awaitingBack.current = false;
    writeUrl();
  }, [urlPerson, writeUrl]);
  /** Closes the panel and puts the list's URL back: Back when the panel has its own history entry, else a replace. */
  const closePanel = React.useCallback(() => {
    setOpenId(null);
    const entry = pushedPanel.current;
    if (!entry) return;
    pushedPanel.current = null;
    /* Back only when the panel's own entry is showing; otherwise the URL effect replaces ?person away. */
    if (closePushedPanel(router, "person", entry)) awaitingBack.current = true;
  }, [router]);
  const scrollOnLand = React.useRef(false);
  const pendingFocus = React.useRef<string | null>(null);
  const changePage = (next: number) => {
    scrollOnLand.current = true;
    setPageState(next);
  };

  const chosen = pool.filter((m) => selected.has(m.id));
  const target = chosen.length ? chosen : rows;
  const copyLabel = chosen.length ? `Copy email addresses of ${plural(chosen.length, "selected person", "selected people")}` : `Copy ${plural(rows.length, "email address", "email addresses")}`;

  const update = (id: string, change: (m: Member) => Member) => setMembers((list) => list.map((m) => (m.id === id ? change(m) : m)));
  /** Real data: payments deleted here, so an earlier Record or Edit toast's Undo does nothing for them. */
  const deletedPayments = React.useRef(new Set<string>());
  /** Real data: how to withdraw the Undo of each Add person. A payment recorded for them ends it. */
  const addUndos = React.useRef(new Map<string, () => void>());
  /** Real data: the tiers Record payment offers, plus a deleted tier the person or the payment is already on. Undefined hides the field. */
  const paymentTiers = (m: Member, payment?: Payment) => {
    if (!initial?.tiers) return undefined;
    const list: (TierRef & { price?: number })[] = [...initial.tiers];
    for (const t of [m.tier, payment?.tier]) if (t && !list.some((x) => x.id === t.id)) list.push({ id: t.id, name: t.name });
    return list;
  };
  /**
   * Real data: after a payment save the panel and the list are read again. A refusal the dialog can show comes back
   * for it; a payment changed or deleted by someone else closes the dialog with a toast, now that the panel is fresh.
   */
  const paymentRefused = (personId: string, result: ManualPaymentResult | null): PaymentSaveResult | null => {
    void fetchDetail(personId);
    router.refresh();
    if (result?.status === "success") return null;
    const code = result?.data?.code;
    if (code === "amount") return { fields: { amount: "Enter an amount, for example 25" } };
    if (code === "date") return { fields: { date: "Choose today or an earlier date" } };
    if (code === "note") return { fields: { note: "We couldn't accept this note. Shorten it and try again." } };
    if (code === "session") return { message: DIALOG_SESSION_EXPIRED };
    if (code === "conflict" || code === "not_found" || code === "not_manual") {
      close();
      toast({ title: SAVE_FAILED, tone: "danger" });
      return {};
    }
    return { message: DIALOG_SAVE_FAILED };
  };
  const afterPaymentUndo = (personId: string, work: Promise<{ status: string }>) =>
    work
      .catch(() => ({ status: "error" }))
      .then((result) => {
        void fetchDetail(personId);
        router.refresh();
        return result;
      });
  const emailTaken = (email: string, except?: string) => members.some((m) => m.id !== except && m.email.toLowerCase() === email.trim().toLowerCase());
  /* Someone who cancelled can be added again: add_member gives them a new membership. */
  const cancelledWith = (email: string) => members.find((m) => m.cancelledAt && m.email.toLowerCase() === email.trim().toLowerCase());
  const close = () => setDialog(null);

  /** Sets someone's tags on screen. `log` (demo): add the Activity lines now, for changes saved at once (the selection bar). */
  function setTags(id: string, tags: string[], log = true) {
    tags.forEach((t) => {
      if (!(t in tagColors)) setTagColors((c) => ({ ...c, [t]: undefined }));
    });
    update(id, (m) => {
      const added = tags.filter((t) => !m.tags.includes(t));
      const removed = m.tags.filter((t) => !tags.includes(t));
      /* Real data: the activity comes from the server (read again after the save). */
      const lines = real || !log || (!added.length && !removed.length) ? [] : [{ id: newId("a"), kind: "tag" as const, title: tagLine(added, removed), at: today, detail: "By Suhanya" }];
      return { ...m, tags, activity: [...lines, ...m.activity] };
    });
  }

  /*
   * The selection bar's tag popover: each click saves at once, but its toast waits until the popover closes, so toasts
   * never stack over the list while you're still choosing (bug bash, 28 Nov). The snapshot is the people as they were
   * at the popover's first change; closing it shows one toast with one Undo for the net change.
   */
  const bulkTags = React.useRef<Snapshot | null>(null);
  function startBulkTags(people: Member[]) {
    bulkTags.current ??= snapshotOf(members, people.map((p) => p.id));
  }
  function flushBulkTags() {
    const snap = bulkTags.current;
    bulkTags.current = null;
    if (!snap) return;
    /* Real data: after every save from the popover has answered (a failed one has already put its people back). */
    void queue.current.then(() => {
      const now = new Map(membersRef.current.map((m) => [m.id, m]));
      const add = new Map<string, string[]>();
      const remove = new Map<string, string[]>();
      const changed: Member[] = [];
      for (const { member: before } of snap.before) {
        const after = now.get(before.id);
        if (!after) continue;
        const on = after.tags.filter((t) => !before.tags.includes(t));
        const off = before.tags.filter((t) => !after.tags.includes(t));
        if (!on.length && !off.length) continue;
        changed.push(after);
        on.forEach((t) => add.set(t, [...(add.get(t) ?? []), before.id]));
        off.forEach((t) => remove.set(t, [...(remove.get(t) ?? []), before.id]));
      }
      if (!changed.length) return;
      const added = [...add.keys()];
      const removed = [...remove.keys()];
      const title =
        added.length && removed.length
          ? `Tagged ${whom(changed)} ${added.join(", ")}, removed ${removed.join(", ")}`
          : added.length
            ? `Tagged ${whom(changed)} ${added.join(", ")}`
            : `Removed ${removed.join(", ")} from ${whom(changed)}`;
      const restored =
        added.length && removed.length
          ? `Restored ${whom(changed)}'s tags`
          : added.length
            ? `Removed ${added.join(", ")} from ${whom(changed)}`
            : `${removed.join(", ")} put back on ${whom(changed)}`;
      const kept = new Set(changed.map((p) => p.id));
      const undoSnap: Snapshot = { before: snap.before.filter((b) => kept.has(b.member.id)) };
      if (!real) return undoable(title, undoSnap, restored);
      undoable(title, undoSnap, restored, undefined, () => saveTagChanges([...remove], [...add]));
    });
  }

  /** Adds every tag in one go per person, so each person's tags are only set once. `quiet`: no toast (the tag popover's comes on close). */
  function tagPeople(tags: string[], people: Member[], quiet = false) {
    if (quiet) startBulkTags(people);
    const changed: Member[] = [];
    people.forEach((p) => {
      const missing = tags.filter((t) => !p.tags.includes(t));
      if (!missing.length) return;
      changed.push(p);
      setTags(p.id, [...p.tags, ...missing]);
    });
    const snap = snapshotOf(members, changed.map((p) => p.id));
    if (!real) return quiet ? undefined : undoable(`Tagged ${whom(changed)} ${tags.join(", ")}`, snap, `Removed ${tags.join(", ")} from ${whom(changed)}`);
    if (!changed.length) return;
    /* Per tag, only the people who didn't have it: Undo takes it off just them. */
    const added = tags.map((t): [string, string[]] => [t, changed.filter((p) => !p.tags.includes(t)).map((p) => p.id)]);
    void commit(snap, () => saveTagChanges(added, [])).then((ok) => {
      if (!ok) return;
      if (openId && changed.some((p) => p.id === openId)) void fetchDetail(openId);
      if (quiet) return;
      undoable(`Tagged ${whom(changed)} ${tags.join(", ")}`, snap, `Removed ${tags.join(", ")} from ${whom(changed)}`, undefined, () =>
        saveTagChanges([], added),
      );
    });
  }

  /** The CSV import: new people and tag additions to people already here, as one change with one Undo. */
  function importPeople(people: NewMember[], tagUpdates: TagUpdate[]) {
    const byEmail = new Map(tagUpdates.map((u) => [u.email.trim().toLowerCase(), u.tags]));
    const touched = members.filter((m) => byEmail.has(m.email.trim().toLowerCase()));
    const rejoining = people.flatMap((d) => cancelledWith(d.email) ?? []);
    const created: Member[] = people.map((d) => {
      const prior = cancelledWith(d.email);
      return {
        id: prior?.id ?? newId("m"),
        firstName: d.firstName,
        lastName: d.lastName,
        email: d.email,
        /* Real data: imports join today (the request's day); the dialog's date is the demo's. */
        joinedAt: real ? today : d.joinedAt,
        subscribed: true,
        tags: [...(prior?.tags ?? []), ...d.tags.filter((t) => !prior?.tags.includes(t))],
        /* Real data stores no tier yet (docs/launch/gaps/people.md), and the dialog is given none then. */
        tier: real ? undefined : d.tier,
        payments: prior?.payments ?? [],
        ...(real ? { payPalLive: prior?.payPalLive ?? false } : {}),
        activity: [{ id: newId("a"), kind: "joined", title: joinedTitle({ howJoined: "Imported" }), at: real ? today : d.joinedAt }, ...(prior?.activity ?? [])],
        howJoined: d.howJoined,
        referrals: prior?.referrals ?? [],
      };
    });
    const snap = { ...snapshotOf(members, [...touched, ...rejoining].map((m) => m.id)), created: created.map((m) => m.id) };
    const newTags = [...created.flatMap((m) => m.tags), ...[...byEmail.values()].flat()];
    setTagColors((c) => {
      const next = { ...c };
      for (const t of newTags) if (!(t in next)) next[t] = undefined;
      return next;
    });
    const replaced = new Set(rejoining.map((m) => m.id));
    setMembers((list) => [
      ...created,
      ...list.filter((m) => !replaced.has(m.id)).map((m) => {
        const add = byEmail.get(m.email.trim().toLowerCase());
        if (!add) return m;
        const fresh = add.filter((t) => !m.tags.some((x) => x.toLowerCase() === t.toLowerCase()));
        if (!fresh.length) return m;
        const line = { id: newId("a"), kind: "tag" as const, title: tagLine(fresh, []), at: today, detail: "By Suhanya" };
        return { ...m, tags: [...m.tags, ...fresh], activity: [line, ...m.activity] };
      }),
    ]);
    close();
    /* One toast for the whole import: the people and any tags it created. With nobody new, the tagging toast. */
    const madeTags = new Set(newTags.filter((t) => !(t in tagColors)).map((t) => t.toLowerCase()));
    const fresh = (m: Member) => (byEmail.get(m.email.trim().toLowerCase()) ?? []).filter((t) => !m.tags.some((x) => x.toLowerCase() === t.toLowerCase()));
    const retagged = touched.filter((m) => fresh(m).length);
    const freshTags = [...new Set(retagged.flatMap(fresh))];
    const added = `Added ${whom(created)}`;
    const title = created.length
      ? `${added}${madeTags.size ? ` and ${plural(madeTags.size, "new tag")}` : ""}`
      : retagged.length
        ? `Tagged ${whom(retagged)} ${freshTags.join(", ")}`
        : null;
    const restored = created.length ? `Removed ${whom(created)}` : `Removed ${freshTags.join(", ")} from ${whom(retagged)}`;
    if (!real) return title ? undoable(title, snap, restored) : undefined;
    /* Real data: no Undo yet (it would need the import's own ids back); the next read swaps in the stored people.
       If the people were added but a tag step failed, the added people stay and the read drops the unsaved tags. */
    let tagsFailed = false;
    void commit(snap, async () => {
      const result = await importPeopleAction(
        people.map((p) => ({ email: p.email, firstName: p.firstName, lastName: p.lastName, tags: p.tags })),
        tagUpdates,
      );
      tagsFailed = result.status === "success" && Boolean(result.data?.tagsFailed);
      return result;
    }).then((ok) => {
      if (!ok) return;
      // With nobody new, the toast is about the tags: not shown when they didn't all save. With people, it leaves out the tags.
      if (title && !(tagsFailed && !people.length)) toast({ title: tagsFailed ? added : title });
      if (!tagsFailed) return;
      toast({ title: SAVE_FAILED, tone: "danger" });
      router.refresh();
    });
  }

  function withoutKey<T>(record: Record<string, T>, key: string): Record<string, T> {
    return Object.fromEntries(Object.entries(record).filter(([k]) => k !== key));
  }

  function copy(text: string, message: string) {
    navigator.clipboard?.writeText(text).then(
      () => toast({ title: message }),
      () => toast({ title: "Couldn't copy. Select it below to copy it yourself", description: text }),
    );
  }

  function step(direction: 1 | -1) {
    const i = rows.findIndex((m) => m.id === openId);
    const next = rows[i + direction];
    if (next) setOpenId(next.id);
  }


  /* ---------- keyboard and mouse on the list ---------- */

  const listRef = React.useRef<HTMLDivElement>(null);
  /** The rows as the list shows them now (sort and filter applied), and the ids a render ago. */
  const rowsRef = React.useRef(pageRows);
  const prevIds = React.useRef<string[]>([]);
  /** Where a Shift range starts: the last row ticked or unticked by hand. */
  const anchor = React.useRef<string | null>(null);
  /** The selection when a Shift+Arrow run began, so moving back shrinks it again. */
  const extendBase = React.useRef<Set<string> | null>(null);
  /** The one row that is a tab stop: the last one focused. */
  const activeId = React.useRef<string | null>(null);
  const lastIndex = React.useRef(0);

  const rowEl = (id: string) => listRef.current?.querySelector<HTMLElement>(`[data-member-id="${CSS.escape(id)}"]`)?.closest<HTMLElement>("tr") ?? null;
  const rowIdOf = (el: Element | null) => el?.closest("tbody tr")?.querySelector<HTMLElement>("[data-member-id]")?.dataset.memberId ?? null;
  const lostFocus = () => !document.activeElement || document.activeElement === document.body;

  /** Ticks or unticks one row. With `range`, every row between the anchor and this one takes this row's new state. */
  function toggleRow(id: string, range = false) {
    extendBase.current = null;
    const ids = rowsRef.current.map((m) => m.id);
    const from = range && anchor.current ? ids.indexOf(anchor.current) : -1;
    const to = ids.indexOf(id);
    const span = from >= 0 && to >= 0 ? ids.slice(Math.min(from, to), Math.max(from, to) + 1) : [id];
    anchor.current = id;
    setSelected((cur) => {
      const on = !cur.has(id);
      const next = new Set(cur);
      for (const x of span) {
        if (on) next.add(x);
        else next.delete(x);
      }
      return next;
    });
  }

  /** Keys on a focused row. Checkboxes and other controls inside the list keep their own keys. */
  const barRef = React.useRef<HTMLDivElement>(null);
  const onListKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (e.defaultPrevented || e.altKey || isTyping(target) || inOwnWidget(target)) return;
    /* With people selected, Tab from a row (or its checkbox) goes straight to the selection bar. */
    if (e.key === "Tab" && !e.shiftKey && !e.ctrlKey && !e.metaKey && chosen.length && target.closest("tbody")) {
      const first = barRef.current?.querySelector<HTMLElement>("button");
      if (first) {
        e.preventDefault();
        first.focus();
        return;
      }
    }
    const mod = e.ctrlKey || e.metaKey;
    if (mod && (e.key === "a" || e.key === "A")) {
      e.preventDefault();
      extendBase.current = null;
      /* The page first; once the whole page is selected, everyone in the list. */
      const onPage = rowsRef.current.map((m) => m.id);
      setSelected(new Set((onPage.every((x) => selected.has(x)) ? rows : rowsRef.current).map((m) => m.id)));
      return;
    }
    const id = target.tagName === "TR" ? rowIdOf(target) : null;
    if (mod || !id) return;
    const list = rowsRef.current;
    const at = list.findIndex((m) => m.id === id);
    const step = e.key === "ArrowDown" || (!e.shiftKey && e.key === "j") ? 1 : e.key === "ArrowUp" || (!e.shiftKey && e.key === "k") ? -1 : 0;
    if (step) {
      e.preventDefault();
      if (!e.shiftKey && (at + step < 0 || at + step >= list.length)) {
        /* Past the first or last row of the page: on to the neighbouring page, landing on its nearest row. */
        const nextPage = visiblePage + step;
        if (nextPage < 1 || nextPage > pageCount) return;
        extendBase.current = null;
        pendingFocus.current = rows[step > 0 ? (nextPage - 1) * PAGE_SIZE : nextPage * PAGE_SIZE - 1]?.id ?? null;
        changePage(nextPage);
        return;
      }
      const next = Math.max(0, Math.min(list.length - 1, at + step));
      if (e.shiftKey) {
        if (!extendBase.current) {
          extendBase.current = new Set(selected);
          anchor.current = id;
        }
        const from = list.findIndex((m) => m.id === anchor.current);
        const base = extendBase.current;
        const span = list.slice(Math.min(from, next), Math.max(from, next) + 1).map((m) => m.id);
        setSelected(new Set([...base, ...span]));
      } else {
        extendBase.current = null;
      }
      rowEl(list[next].id)?.focus();
      return;
    }
    if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      extendBase.current = null;
      rowEl(list[e.key === "Home" ? 0 : list.length - 1].id)?.focus();
      return;
    }
    if (e.key === " " || e.key === "x" || e.key === "X") {
      e.preventDefault();
      toggleRow(id, e.shiftKey);
    }
  };

  /** Shift+click selects a range, Ctrl or Cmd+click toggles one row; neither opens the sheet. */
  const onListClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!e.shiftKey && !e.ctrlKey && !e.metaKey) return;
    const id = rowIdOf(e.target as Element);
    if (!id) return;
    e.preventDefault();
    e.stopPropagation();
    toggleRow(id, e.shiftKey);
    rowEl(id)?.focus({ preventScroll: true });
  };

  /** The row you last focused is the list's one tab stop, and the place to come back to. */
  const onListFocus = (e: React.FocusEvent<HTMLDivElement>) => {
    const id = e.target.tagName === "TR" ? rowIdOf(e.target) : null;
    if (!id) return;
    activeId.current = id;
    lastIndex.current = Math.max(0, rowsRef.current.findIndex((m) => m.id === id));
    applyTabStops();
  };

  /* The kit makes every clickable row a tab stop. Keep only one, so Tab crosses the list in a single press. */
  function applyTabStops() {
    const trs = Array.from(listRef.current?.querySelectorAll<HTMLElement>("tbody tr") ?? []);
    const ids = trs.map((tr) => rowIdOf(tr));
    const keep = activeId.current && ids.includes(activeId.current) ? activeId.current : ids[0];
    trs.forEach((tr, i) => {
      tr.tabIndex = ids[i] === keep ? 0 : -1;
    });
  }

  /** Puts focus on the row at this position (or the nearest one), when nothing else has taken it. */
  function refocusRow(index: number) {
    const list = rowsRef.current;
    if (!list.length || overlayOpen() || !(lostFocus() || listRef.current?.contains(document.activeElement))) return;
    rowEl(list[Math.max(0, Math.min(index, list.length - 1))].id)?.focus();
  }

  const latest = React.useRef({ chosen, rows, copyEmails });
  React.useEffect(() => {
    latest.current = { chosen, rows, copyEmails };
  });

  // When the sheet closes (Escape, the close button, a click outside, or after deleting), focus goes back to
  // that member's row, or to the one that took its place.
  const prevOpenId = React.useRef(openId);
  React.useEffect(() => {
    const was = prevOpenId.current;
    prevOpenId.current = openId;
    if (!was || openId) return;
    const at = prevIds.current.indexOf(was);
    const timer = window.setTimeout(() => {
      if (overlayOpen()) return;
      const el = rowEl(was);
      if (el) el.focus();
      else refocusRow(at);
    }, 80);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId]);

  // After a dialog closes, or a selection is cleared, focus that lived there goes to the row you were on.
  const prevDialog = React.useRef(dialog);
  const prevCount = React.useRef(selected.size);
  React.useEffect(() => {
    const closed = prevDialog.current && !dialog;
    const cleared = prevCount.current > 0 && selected.size === 0;
    prevDialog.current = dialog;
    prevCount.current = selected.size;
    if (!closed && !cleared) return;
    const opener = closed ? dialogOpener.current : null;
    if (closed) dialogOpener.current = null;
    const timer = window.setTimeout(() => {
      if (!lostFocus()) return;
      if (opener?.isConnected) opener.focus();
      else refocusRow(lastIndex.current);
    }, 80);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dialog, selected.size]);

  React.useEffect(() => {
    rowsRef.current = pageRows;
    prevIds.current = pageRows.map((m) => m.id);
    applyTabStops();
    if (pageLoading) return;
    if (pendingFocus.current) {
      const el = rowEl(pendingFocus.current);
      if (el) {
        pendingFocus.current = null;
        el.focus();
      }
    }
    if (scrollOnLand.current) {
      scrollOnLand.current = false;
      listRef.current?.scrollIntoView({ block: "start" });
    }
  });

  // Shortcuts that work from anywhere on the page, unless typing, or a dialog, menu or list of options has the keyboard.
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const el = e.target instanceof HTMLElement ? e.target : null;
      if (isTyping(el) || inOwnWidget(el) || overlayOpen()) return;
      const now = latest.current;
      if (e.key === "/" && plain(e) && !e.shiftKey) {
        const field = document.querySelector<HTMLInputElement>('input[type="search"], input[aria-label="Search by name, email or tag"]');
        if (!field) return;
        e.preventDefault();
        field.focus();
        return;
      }
      if (e.key === "Escape" && plain(e) && !e.shiftKey) {
        setSelected((s) => (s.size ? new Set() : s));
        return;
      }
      if ((e.key === "Delete" || e.key === "Backspace") && plain(e) && !e.shiftKey) {
        // Always through the confirmation. A selection first; otherwise the row that has focus.
        const focused = rowIdOf(el);
        const person = focused ? now.rows.find((m) => m.id === focused) : undefined;
        const people = now.chosen.length ? now.chosen : person ? [person] : [];
        if (!people.length) return;
        e.preventDefault();
        setDialog({ kind: "deleteMany", people });
        return;
      }
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key === "c" || e.key === "C")) {
        // Copy the selected people's emails, but never take over copying highlighted text.
        if (!now.chosen.length || window.getSelection()?.toString()) return;
        e.preventDefault();
        now.copyEmails(now.chosen);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const setFilter = <K extends keyof Filters>(k: K, v: Filters[K]) => {
    setFilters((f) => ({ ...f, [k]: v }));
    setSelected(new Set());
  };

  /** After a filter button goes away or the filters clear, focus goes to the nearest button that is left, unless focus has already moved on. */
  function refocus(key: FilterKey | null) {
    window.setTimeout(() => {
      if (document.activeElement && document.activeElement !== document.body) return;
      const fallback = key && !moreFilters.includes(key) ? triggers.current[key] : moreButton.current;
      (fallback ?? triggers.current.tags)?.focus();
    }, 0);
  }

  /** Reset for a filter's popover: back to the default, or out of the row for one added from More with nothing chosen. */
  function resetOf(key: FilterKey) {
    if (isApplied(key, filters)) return { label: key === "joined" ? "Clear dates" : key === "membership" ? "Show subscribed only" : "Clear filter", run: () => removeFilter(key) };
    if (moreFilters.includes(key)) return { label: "Remove filter", run: () => removeFilter(key) };
    return undefined;
  }

  function removeFilter(key: FilterKey) {
    setPinned((list) => list.filter((k) => k !== key));
    setOpenFilter(null);
    setFilter(key, noFilters[key]);
    if (key === "tags") setFilter("tagMode", "any");
    refocus(key);
  }

  function clearFilters() {
    setPinned([]);
    setOpenFilter(null);
    setFilters(noFilters);
    setSelected(new Set());
    refocus(null);
  }

  /** Enter in the search box with operators in it: each one sets its filter, as if chosen in that filter's popover. */
  function applyQuickFilters(result: QuickResult) {
    setFilters((f) => ({ ...f, ...result.set, tagMode: result.set.tags ? "any" : f.tagMode }) as Filters);
    setSelected(new Set());
  }

  /** A popover opens or closes. A filter added from More stays in the row, even empty, until its × removes it. */
  function changeOpen(key: FilterKey, open: boolean) {
    setOpenFilter((cur) => (open ? key : cur === key ? null : cur));
  }

  /** A checkbox list for one filter. */
  const checkList = (key: CheckKey, label: string, options: { value: string; label: string }[]) => (
    <CheckList
      fieldKey={key}
      label={label}
      options={options}
      pool={pool}
      filters={filters}
      q={sq}
      onApply={(values) => {
        setFilter(key, values as never);
        changeOpen(key, false);
      }}
      onCancel={() => changeOpen(key, false)}
      onReset={resetOf(key)}
    />
  );
  const fromData = (values: string[]) => values.map((v) => ({ value: v, label: v }));

  const filterEditor: Record<FilterKey, React.ReactNode> = {
    tags: (
      <FilterEditor>
        {tagsFailed ? (
          <TagsFailed onRetry={() => (realTagsFailed ? router.refresh() : setRetried((r) => ({ ...r, tags: true })))} />
        ) : (
          <>
            <TagCheckList
              fieldKey="tags"
              label="Tags"
              options={allTags}
              colors={tagColors}
              pool={pool}
              filters={filters}
              q={sq}
              onApply={(tags) => {
                setFilter("tags", tags);
                setFilter("tagMode", "any");
                changeOpen("tags", false);
              }}
              onCancel={() => changeOpen("tags", false)}
              onReset={resetOf("tags")}
            />
          </>
        )}
      </FilterEditor>
    ),
    notTags: (
      <FilterEditor>
        {tagsFailed ? (
          <TagsFailed onRetry={() => (realTagsFailed ? router.refresh() : setRetried((r) => ({ ...r, tags: true })))} />
        ) : (
          <>
            <TagCheckList
              fieldKey="notTags"
              label="Not tagged"
              options={allTags}
              colors={tagColors}
              pool={pool}
              filters={filters}
              q={sq}
              onApply={(tags) => {
                setFilter("notTags", tags);
                changeOpen("notTags", false);
              }}
              onCancel={() => changeOpen("notTags", false)}
              onReset={resetOf("notTags")}
            />
          </>
        )}
      </FilterEditor>
    ),
    membership: checkList(
      "membership",
      "Membership",
      membershipOptions.map((v) => ({ value: v, label: membershipLabels[v] })),
    ),
    tier: checkList("tier", "Tier", fromData(tierOptions)),
    joined: (
      <FilterEditor>
        <JoinedEditor
          initial={filters.joined}
          onApply={(rule) => {
            setFilter("joined", rule);
            changeOpen("joined", false);
          }}
          onCancel={() => changeOpen("joined", false)}
          onReset={resetOf("joined")}
        />
      </FilterEditor>
    ),
  };

  /** "A", "A or B", "A, B or C": the choices in plain words. */
  const joinWords = (values: string[], word: "or" | "and") => (values.length < 2 ? values.join("") : `${values.slice(0, -1).join(", ")} ${word} ${values[values.length - 1]}`);
  /** What an applied filter says, in full and in plain words, e.g. "Tagged Board or Volunteer". Empty when the filter is not applied. */
  const summaryOf = (key: FilterKey, filters: Filters): string => {
    switch (key) {
      case "tags":
        return filters.tags.length ? `Tagged ${joinWords(filters.tags, filters.tagMode === "all" ? "and" : "or")}` : "";
      case "notTags":
        return filters.notTags.length ? `Not tagged ${joinWords(filters.notTags, "or")}` : "";
      case "membership":
        return isDefaultMembership(filters.membership) ? "" : joinWords(filters.membership.map((v) => membershipLabels[v]), "or");
      case "joined": {
        const j = filters.joined;
        if (!j.from && !j.to) return "";
        const rule = formatDateRule(j);
        return `Joined ${rule[0].toLowerCase()}${rule.slice(1)}`;
      }
      default:
        return filters[key].length ? `${filterLabels[key]}: ${joinWords(filters[key], "or")}` : "";
    }
  };
  const filterSummary = (key: FilterKey) => summaryOf(key, filters);
  /** How many values an applied filter has: the number in its button's circle. A date rule counts as one. */
  const appliedCount = (key: FilterKey) => (key === "joined" ? 1 : filters[key].length);


  /** How many people are on each tier, for the Tier column filter. */
  const tierCounts = React.useMemo(() => {
    const out = new Map<string, number>();
    for (const m of pool) for (const t of tiersOf(m)) out.set(t, (out.get(t) ?? 0) + 1);
    return out;
  }, [pool]);

  /** How many people in the directory have each tag, for the Tags column filter. */
  const tagCounts = React.useMemo(() => {
    const out = new Map<string, number>();
    for (const m of pool) for (const t of m.tags) out.set(t, (out.get(t) ?? 0) + 1);
    return out;
  }, [pool]);

  const columns: TableColumn<Member>[] = [
    {
      key: "select",
      width: "var(--space-7)",
      resizable: false,
      header: (
        <SelectBox>
          <Checkbox
            aria-label="Select all"
            checked={pageRows.length > 0 && pageRows.every((m) => selected.has(m.id)) ? true : pageRows.some((m) => selected.has(m.id)) ? "indeterminate" : false}
            onCheckedChange={(v) =>
              setSelected((cur) => {
                const next = new Set(cur);
                for (const m of pageRows) {
                  if (v === true) next.add(m.id);
                  else next.delete(m.id);
                }
                return next;
              })
            }
          />
        </SelectBox>
      ),
      render: (m) => (
        <SelectBox data-member-id={m.id}>
          <Checkbox
            aria-label={`Select ${fullName(m) || "person"}`}
            checked={selected.has(m.id)}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
            onCheckedChange={() => toggleRow(m.id)}
          />
        </SelectBox>
      ),
    },
    {
      key: "name",
      width: "calc(var(--space-8) * 4)",
      /* Room for a short name and its Cancelled or Unsubscribed badge. */
      minWidth: 160,
      header: "Name",
      sortKey: "name",
      render: (m) => {
        return (
          <NameStack>
            <NameCell>
              <TruncatedText tooltip>{fullName(m) || "No name"}</TruncatedText>
              {m.cancelledAt ? <Badge>Cancelled</Badge> : !m.subscribed && <Badge>Unsubscribed</Badge>}
            </NameCell>
            <MobileEmail>{m.email || "No email"}</MobileEmail>
          </NameStack>
        );
      },
    },
    ...optionalColumns
      .filter(([key]) => shown.has(key))
      .map(([key, label]): TableColumn<Member> => {
        const blank = "—";
        switch (key) {
          case "email":
            return {
              key,
              width: "calc(var(--space-8) * 4)",
              minWidth: 120,
              header: label,
              sortKey: key,
              /* Clicking an email copies it (the rest of the row still opens the person). */
              render: (m) =>
                m.email ? (
                  <EmailCopy
                    type="button"
                    $variant="ghost"
                    $size="sm"
                    aria-label={`Copy ${m.email}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      copy(m.email, `Copied ${m.email}`);
                    }}
                    onKeyDown={(e) => e.stopPropagation()}
                  >
                    <span>{m.email}</span>
                    <CopyHint aria-hidden="true">
                      <Icon icon={Copy} size={14} />
                    </CopyHint>
                  </EmailCopy>
                ) : (
                  <Wrap>No email</Wrap>
                ),
            };
          case "tags":
            return {
              key: "tags",
              /* Two tags and a "+N" fit; a resizable table needs a starting width. */
              width: "calc(var(--space-8) * 3.5)",
              minWidth: 96,
              header: "Tags",
              /* The same filter as the Tags button above the table: picking tags here sets it, "any of them" by default. */
              filter: {
                label: "Tag",
                options: sortTagNames(allTags, tagColors).map((t) => ({ value: t, label: t, count: tagCounts.get(t) ?? 0, display: <Tag color={tagColors[t]}>{t}</Tag> })),
                selected: filters.tags,
                onChange: (tags) => {
                  setFilter("tags", tags);
                  if (tags.length < 2) setFilter("tagMode", "any");
                },
              },
              render: (m) => (m.tags.length ? <FittedTags tags={m.tags} colors={tagColors} /> : null),
            };
          case "value":
            return { key, width: "calc(var(--space-8) * 2.75)", header: label, sortKey: key, align: "right", defaultSortDirection: "desc", render: (m) => <Ends>{formatMoney(totalPaid(m))}</Ends> };
          case "tier":
            return {
              key,
              width: "calc(var(--space-8) * 2.5)",
              header: label,
              sortKey: key,
              /* The same filter as the Tier button above the table. */
              filter: {
                label: "Tier",
                options: tierOptions.map((t) => ({ value: t, label: t, count: tierCounts.get(t) ?? 0 })),
                selected: filters.tier,
                onChange: (tiers) => setFilter("tier", tiers),
              },
              /* A gifted membership shows with the tier: "Supporter · Gifted membership". */
              render: (m) => <TruncatedText tooltip>{tiersOf(m).join(" · ")}</TruncatedText>,
            };
          case "joined":
            return { key, width: "calc(var(--space-8) * 2)", header: label, sortKey: key, defaultSortDirection: "desc", render: (m) => <Ends>{formatDate(m.joinedAt)}</Ends> };
          case "emailed":
            return {
              key,
              width: "calc(var(--space-8) * 2)",
              header: label,
              sortKey: key,
              defaultSortDirection: "desc",
              render: (m) => {
                const last = lastEmailedAt(m);
                return <Ends>{last ? formatDate(last) : blank}</Ends>;
              },
            };
          case "referred":
            return { key, width: "calc(var(--space-8) * 3)", header: label, sortKey: key, render: (m) => <TruncatedText tooltip>{m.referredBy || blank}</TruncatedText> };
        }
      }),
    {
      key: "columnsMenu",
      width: "var(--space-7)",
      /* Last and not resizable, so it takes the spare room and the button stays at the right edge. */
      resizable: false,
      align: "right",
      header: (
        <DropdownMenu>
          {/* No pinning on click: a pinned tooltip would stay open over the menu this button opens. */}
          <Tooltip content="Show columns" pinOnClick={false}>
            <DropdownMenuTrigger asChild>
              <Button type="button" $variant="ghost" aria-label="Show columns">
                <Icon icon={Columns3} size={16} />
              </Button>
            </DropdownMenuTrigger>
          </Tooltip>
          <DropdownMenuContent align="end">
            {/* Name is always shown: it's how you tell people apart. */}
            <DropdownMenuCheckboxItem checked disabled>
              Name
            </DropdownMenuCheckboxItem>
            {optionalColumns.map(([key, label]) => (
              <DropdownMenuCheckboxItem
                key={key}
                checked={shown.has(key)}
                onSelect={(e) => e.preventDefault()}
                onCheckedChange={(on) => toggleColumn(key, on === true)}
              >
                {label}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      ),
      render: () => null,
    },
  ];

  function exportCsv(people: Member[]) {
    if (!people.length) return toast({ title: "No people to download" });
    downloadCsv("sdc-people.csv", peopleCsv(people, shown));
    toast({ title: `Downloaded a spreadsheet of ${plural(people.length, "person", "people")}` });
  }

  function copyEmails(people: Member[]) {
    const emails = people.map((p) => p.email.trim()).filter(Boolean);
    if (!emails.length) return toast({ title: "No email addresses to copy" });
    copy(emails.join(", "), `Copied ${plural(emails.length, "email address", "email addresses")}`);
  }

  /** Removes the tags from everyone who has any of them. */
  function removeTags(tags: string[], people: Member[], quiet = false) {
    if (quiet) startBulkTags(people);
    const changed: Member[] = [];
    people.forEach((p) => {
      if (!p.tags.some((t) => tags.includes(t))) return;
      changed.push(p);
      setTags(p.id, p.tags.filter((t) => !tags.includes(t)));
    });
    const snap = snapshotOf(members, changed.map((p) => p.id));
    const title = `Removed ${tags.join(", ")} from ${whom(changed)}`;
    const restored = `${tags.join(", ")} put back on ${whom(changed)}`;
    if (!real) return quiet ? undefined : undoable(title, snap, restored);
    if (!changed.length) return;
    const removed = tags.map((t): [string, string[]] => [t, changed.filter((p) => p.tags.includes(t)).map((p) => p.id)]);
    void commit(snap, () => saveTagChanges([], removed)).then((ok) => {
      if (!ok) return;
      if (openId && changed.some((p) => p.id === openId)) void fetchDetail(openId);
      if (quiet) return;
      undoable(title, snap, restored, undefined, () => saveTagChanges(removed, []));
    });
  }

  /** Permanent: the people leave the directory, the selection and, if open, the sheet. */
  function deletePeople(people: Member[]) {
    const ids = new Set(people.map((p) => p.id));
    const snap = snapshotOf(members, ids);
    setMembers((list) => list.filter((m) => !ids.has(m.id)));
    setSelected((s) => new Set([...s].filter((id) => !ids.has(id))));
    if (openId && ids.has(openId)) closePanel();
    /* Real data: no Undo yet (docs/launch/gaps/people.md). Anyone not deleted goes back on screen, and the list is read again. */
    if (real) {
      const all = [...ids];
      all.forEach((id) => deleting.current.add(id));
      queue.current = queue.current.then(async () => {
        const removed = new Set<string>();
        const admins = new Set<string>();
        for (let i = 0; i < all.length; i += BULK_BATCH) {
          const result = await deletePeopleAction(all.slice(i, i + BULK_BATCH)).catch(() => null);
          result?.data?.removed.forEach((id) => removed.add(id));
          result?.data?.admins.forEach((id) => admins.add(id));
          if (!result?.data) break;
        }
        const gone = people.filter((p) => removed.has(p.id));
        const kept = people.filter((p) => !removed.has(p.id));
        kept.forEach((p) => deleting.current.delete(p.id));
        if (gone.length) toast({ title: `Deleted ${whom(gone)}` });
        if (!kept.length) return;
        setMembers((list) => restore(list, { before: snap.before.filter((b) => !removed.has(b.member.id)) }));
        router.refresh();
        const keptAdmins = kept.filter((p) => admins.has(p.id));
        const others = kept.filter((p) => !admins.has(p.id));
        if (keptAdmins.length) toast({ title: `${whom(keptAdmins)} ${keptAdmins.length === 1 ? "is an admin" : "are admins"}, so they can't be deleted`, tone: "danger" });
        if (others.length) toast({ title: `Couldn't delete ${whom(others)}`, tone: "danger" });
      });
      return;
    }
    // Stopping someone's payments can't be taken back, so a delete that includes anyone who pays has no Undo.
    if (people.some(isPaying)) toast({ title: `Deleted ${whom(people)}` });
    else undoable(`Deleted ${whom(people)}`, snap, `Restored ${whom(people)}`);
  }

  /** Opens the confirm for the people unsubscribing would change; if none, says so instead. */
  function askUnsubscribe(people: Member[]) {
    const change = people.filter((p) => p.subscribed);
    if (!change.length) return toast({ title: people.length === 1 ? `${nameOf(people[0])} is already unsubscribed` : "Everyone selected is already unsubscribed" });
    setDialog({ kind: "unsubscribe", people: change, skipped: people.length - change.length });
  }

  /** Opens the confirm for the people cancelling would change; if none, says so instead. */
  function askCancel(people: Member[]) {
    const change = people.filter((p) => !p.cancelledAt);
    if (!change.length) return toast({ title: people.length === 1 ? `${nameOf(people[0])} has already cancelled` : "Everyone selected has already cancelled" });
    setDialog({ kind: "cancel", people: change, skipped: people.length - change.length });
  }

  /**
   * An admin stops every email to them. Logged in Activity with who did it. Undo (right after only) starts their emails
   * again; after that only the person can, through their own link.
   */
  function unsubscribePeople(people: Member[]) {
    const ids = new Set(people.map((p) => p.id));
    const snap = snapshotOf(members, ids);
    setMembers((list) =>
      list.map((m) =>
        ids.has(m.id)
          ? real
            ? { ...m, subscribed: false }
            : { ...m, subscribed: false, activity: [{ id: newId("a"), kind: "status" as const, title: "Unsubscribed from emails", at: today, detail: "By Suhanya" }, ...m.activity] }
          : m,
      ),
    );
    setSelected(new Set());
    if (!real) return undoable(`Unsubscribed ${whom(people)}`, snap, `Resubscribed ${whom(people)}`);
    /* Real data: no Undo (admins can't resubscribe anyone; docs/launch/gaps/people.md). */
    void commitInBatches([...ids], snap, (batch) => unsubscribeMembers(batch)).then((ok) => {
      if (!ok) return;
      toast({ title: `Unsubscribed ${whom(people)}` });
      if (openId && ids.has(openId)) void fetchDetail(openId);
    });
  }

  /**
   * Ends their memberships: they move to Cancelled (out of the default view) and stay findable.
   * Their past payments stay as they are.
   * Stopping someone's payments can't be taken back, so cancelling anyone who pays has no Undo.
   */
  function cancelMemberships(people: Member[]) {
    const ids = new Set(people.map((p) => p.id));
    const snap = snapshotOf(members, ids);
    setMembers((list) =>
      list.map((m) =>
        ids.has(m.id)
          ? real
            ? { ...m, cancelledAt: today }
            : { ...m, cancelledAt: today, activity: [{ id: newId("a"), kind: "cancelled" as const, title: "Cancelled membership", at: today, detail: "By Suhanya" }, ...m.activity] }
          : m,
      ),
    );
    setSelected(new Set());
    const one = people.length === 1;
    const title = one ? `Cancelled ${nameOf(people[0])}'s membership` : `Cancelled ${people.length} memberships`;
    if (real) {
      /* Real data: no Undo. A cancelled PayPal subscription can't be brought back. */
      void commitInBatches([...ids], snap, (batch) => cancelMembershipsAction(batch)).then((ok) => {
        if (!ok) return;
        toast({ title });
        if (openId && ids.has(openId)) void fetchDetail(openId);
      });
      return;
    }
    if (people.some(isPaying)) toast({ title });
    else undoable(title, snap, one ? `Restored ${nameOf(people[0])}'s membership` : `Restored ${people.length} memberships`);
  }

  function toggleColumn(key: OptionalColumn, on: boolean) {
    const next = new Set(shown);
    if (on) next.add(key);
    else next.delete(key);
    saveColumns(next);
    if (!on && sort.key === key) setSort({ key: "name", direction: "asc" });
  }

  /* The floating bar stays mounted for the length of its exit animation. */
  const [barMounted, setBarMounted] = React.useState(false);
  const lastCount = React.useRef(0);
  if (chosen.length) lastCount.current = chosen.length;
  if (chosen.length && !barMounted) setBarMounted(true);
  React.useEffect(() => {
    if (chosen.length) return;
    const timer = window.setTimeout(() => setBarMounted(false), 200);
    return () => window.clearTimeout(timer);
  }, [chosen.length]);

  /* While the bar is up, lift the toasts above it (the kit's viewport is fixed at the bottom edge). */
  React.useEffect(() => {
    if (!barMounted) return;
    const viewport = document.querySelector<HTMLElement>('[role="region"] > ol');
    if (!viewport) return;
    viewport.style.bottom = "calc(var(--space-5) + var(--space-7) + var(--space-3))";
    return () => {
      viewport.style.bottom = "";
    };
  }, [barMounted]);

  /* Drag a box over the list to tick every row it touches, like the Outbox. A plain drag replaces the
     selection; Shift, Ctrl or Cmd adds to it. It never starts on buttons, links, column headings or checkboxes. */
  const boxBase = React.useRef<Set<string>>(new Set());
  const marqueeBox = useMarquee({
    enabled: !lab.noPermission && !load.loading && !(lab.loadFailed && !retried.list) && !listFailed && rows.length > 0,
    /* Never from a dialog's or the panel's backdrop: a press there that moved a little ticked rows hidden behind it. */
    canStart: (target) => !overlayOpen() && !target.closest("button, a, th, [role='checkbox']"),
    onStart: (e) => {
      boxBase.current = e.shiftKey || e.ctrlKey || e.metaKey ? new Set(selected) : new Set();
    },
    onBox: (box) => {
      const ids = new Set(boxBase.current);
      for (const cell of document.querySelectorAll<HTMLElement>("[data-member-id]")) {
        const row = cell.closest("tr");
        if (row && touches(row.getBoundingClientRect(), box) && cell.dataset.memberId) ids.add(cell.dataset.memberId);
      }
      setSelected((current) => (ids.size === current.size && [...ids].every((id) => current.has(id)) ? current : ids));
    },
  });

  if (lab.noPermission) return <AccessState />;

  const loading = load.loading;
  const pageFailed = lab.loadFailed && !retried.list;

  const showList = !loading && !pageFailed && !listFailed;

  /* The heading count follows the search and filters (the settled ones, so it holds still while typing or while a filter is open):
     "42 of 165" against the people the Membership filter allows, or just the subscribed count when nothing is active. */
  const narrowed = Boolean(settled.term) || filterCount(settled.applied) > 0;
  const allowed = settled.applied.membership.length ? settled.applied.membership : DEFAULT_MEMBERSHIP;
  const titleTotal = narrowed ? pool.filter((m) => allowed.includes(membershipOf(m))).length : memberCount;
  const titleCount = narrowed ? `${settled.n} of ${titleTotal}` : String(memberCount);


  return (
    <>
    <StatusBanner
      offline={lab.offline}
      reconnecting={lab.reconnecting}
      signedOut={signedOut}
      onSignIn={() => setRetried((r) => ({ ...r, signedIn: true }))}
    />
    <ListPage>
      <ListPageHeader
        title={
          loading || pageFailed || listFailed ? (
            "People"
          ) : (
            <TitleRow>
              People
              <TitleCount aria-hidden="true">({titleCount})</TitleCount>
              <VisuallyHidden>{narrowed ? `, ${titleCount} shown` : `, ${memberCount} subscribed`}</VisuallyHidden>
            </TitleRow>
          )
        }
        actions={
          <>
            {showList && (
              <Tooltip content={copyLabel}>
                <HeaderIconButton type="button" $variant="secondary" aria-label={copyLabel} onClick={() => copyEmails(target)}>
                  <Icon icon={Copy} size={16} />
                </HeaderIconButton>
              </Tooltip>
            )}
            {showList && (
              <Tooltip content="Download as spreadsheet">
                <HeaderIconButton type="button" $variant="secondary" aria-label="Download as spreadsheet" onClick={() => exportCsv(target)}>
                  <Icon icon={Download} size={16} />
                </HeaderIconButton>
              </Tooltip>
            )}
            <SplitButton>
              <Button type="button" onClick={openAdd}>
                <Icon icon={Plus} size={16} />
                Add person
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button ref={addMenuButton} type="button" aria-label="More ways to add people">
                    <Icon icon={ChevronDown} size={16} />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    onSelect={() => {
                      dialogOpener.current = addMenuButton.current;
                      setDialog({ kind: "import" });
                    }}
                  >
                    <Icon icon={FileUp} size={16} />
                    Import from a spreadsheet
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => router.push(signupLinksHref({ create: true }))}>
                    <Icon icon={Link2} size={16} />
                    Create sign-up link
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </SplitButton>
          </>
        }
      />

      {!loading && (pageFailed || listFailed) && (
        <ListFailed onRetry={() => (realListFailed ? router.refresh() : setRetried((r) => ({ ...r, list: true })))} />
      )}

      <FilterArea>
      {/* Nothing to search or filter when the list couldn't load. */}
      {!(pageFailed || listFailed) && (
      <ToolbarBox>
      <Toolbar>
        <SearchBox>
          <QuickSearch
            aria-label="Search names, emails and tags"
            placeholder={quickCopy.placeholder}
            value={q}
            pending={search.pending}
            vocab={vocab}
            onValueChange={(text) => {
              setQ(text);
              setSelected(new Set());
            }}
            onQuickFilters={applyQuickFilters}
            onOpenFilter={(field) => {
              // Tab on "tag", "mem"…: open that filter's picker. One behind More is added to the row first.
              const key = field as FilterKey;
              if (moreFilters.includes(key) && !pinned.includes(key) && !filterSummary(key)) setPinned((list) => [...list, key]);
              setOpenFilter(key);
            }}
          />
        </SearchBox>
      {showList && (
        <FilterRow role="group" aria-label="Filters">
          {[...quickFilters, ...moreFilters.filter((key) => filterSummary(key) || pinned.includes(key))].map((key) => {
            const summary = filterSummary(key);
            const active = summary !== "";
            /* Added from More: it stays in the row, applied or not, until Remove filter in its popover takes it away. */
            return (
              <Popover key={key} open={openFilter === key} onOpenChange={(o) => changeOpen(key, o)}>
                <PopoverTrigger asChild>
                  <FilterButton
                    ref={(el) => {
                      triggers.current[key] = el;
                    }}
                    type="button"
                    $variant="outline"
                    data-applied={active ? "" : undefined}
                    aria-label={active ? `${filterLabels[key]}, applied: ${summary}` : undefined}
                  >
                    {filterLabels[key]}
                    {active && <AppliedCount aria-hidden="true">{appliedCount(key)}</AppliedCount>}
                    <Icon icon={ChevronDown} size={14} />
                  </FilterButton>
                </PopoverTrigger>
                {key === "joined" ? (
                  <DatePopover side="bottom" align="start" sideOffset={4} collisionPadding={16} showClose={false} showArrow={false} aria-label={filterLabels[key]}>
                    <FilterOptionsLoader slow={lab.slowLoading}>{filterEditor[key]}</FilterOptionsLoader>
                  </DatePopover>
                ) : key === "tags" || key === "notTags" ? (
                  <WidePopover side="bottom" align="start" sideOffset={4} collisionPadding={16} showClose={false} showArrow={false} aria-label={filterLabels[key]}>
                    <FilterOptionsLoader slow={lab.slowLoading}>{filterEditor[key]}</FilterOptionsLoader>
                  </WidePopover>
                ) : (
                  <PopoverContent side="bottom" align="start" sideOffset={4} collisionPadding={16} showClose={false} showArrow={false} aria-label={filterLabels[key]}>
                    <FilterOptionsLoader slow={lab.slowLoading}>{filterEditor[key]}</FilterOptionsLoader>
                  </PopoverContent>
                )}
              </Popover>
            );
          })}
          {moreFilters.some((key) => !filterSummary(key) && !pinned.includes(key)) && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <FilterButton ref={moreButton} type="button" $variant="outline">
                  More filters
                  <Icon icon={ChevronDown} size={14} />
                </FilterButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="start"
                onCloseAutoFocus={(e) => {
                  if (!justPicked.current) return;
                  /* The chosen filter's button is already in the row; its editor opens there and takes the focus. */
                  e.preventDefault();
                  setOpenFilter(justPicked.current);
                  justPicked.current = null;
                }}
              >
                {moreFilters
                  .filter((key) => !filterSummary(key) && !pinned.includes(key))
                  .map((key) => (
                    <DropdownMenuItem
                      key={key}
                      onSelect={() => {
                        justPicked.current = key;
                        setPinned((list) => [...list, key]);
                      }}
                    >
                      {filterLabels[key]}
                    </DropdownMenuItem>
                  ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </FilterRow>
      )}
      {loading && <FilterButtonsLoading />}
      </Toolbar>
      </ToolbarBox>
      )}

      {showList && (
        /* The visible results line is gone (the filter buttons already show what's applied); screen readers still hear the count. */
        <VisuallyHidden role="status" aria-live="polite" aria-atomic="true">
          {settled.term || filterCount(settled.applied) ? `${plural(settled.n, "person", "people")} ${settled.n === 1 ? "matches" : "match"}` : ""}
        </VisuallyHidden>
      )}
      </FilterArea>

      {loading && (
        <ListLoading
          takingLonger={load.takingLonger}
          columns={columns.map(({ key, header, width, align, resizable, minWidth, sortKey }) => ({
            key,
            header: typeof header === "string" ? header : "",
            width,
            align,
            resizable,
            minWidth,
            sortKey,
          }))}
          columnWidths={columnWidths}
        />
      )}

      {showList && (
      <ListWrap ref={listRef} role="presentation" onKeyDown={onListKeyDown} onClickCapture={onListClickCapture} onFocus={onListFocus}>
      <VisuallyHidden role="status">{pageLoading || filterPending ? "Updating results" : ""}</VisuallyHidden>
      <Table
        aria-label="People"
        stickyColumns={2}
        resizable
        columnWidths={columnWidths}
        onColumnWidthsChange={saveColumnWidths}
        columns={columns}
        rows={pageRows}
        busy={pageLoading || filterPending}
        getRowId={(m) => m.id}
        onRowClick={(m) => setOpenId(m.id)}
        sort={sort}
        onSortChange={setSort}
        empty={
          <ListEmptyState
            items="people"
            query={noPeople ? "" : sq}
            searchedFields="names, emails and tags"
            filtered={filterCount(appliedFilters) && !noPeople ? "people with these filters" : undefined}
            onClearSearch={() => setQ("")}
            onClearFilters={clearFilters}
            onClearSearchAndFilters={() => {
              setQ("");
              clearFilters();
            }}
            empty={
              !noPeople
                ? {
                    icon: UsersRound,
                    title: "No one is subscribed",
                    description: "Unsubscribed and cancelled people are hidden",
                    action: (
                      <Button type="button" $variant="secondary" onClick={() => setFilter("membership", membershipOptions)}>
                        Show everyone
                      </Button>
                    ),
                  }
                : {
                    icon: UsersRound,
                    title: "No people yet",
                    description: "Add a person, or import people from a spreadsheet",
                    action: (
                      <Button type="button" onClick={openAdd}>
                        <Icon icon={Plus} size={16} />
                        Add person
                      </Button>
                    ),
                  }
            }
          />
        }
      />
      </ListWrap>
      )}

      {showList && (
        <PageBar>
          <Pagination page={page} pageCount={pageCount} pageSize={PAGE_SIZE} total={rows.length} onPageChange={changePage} />
        </PageBar>
      )}
      {showList && barMounted && <BarSpace aria-hidden="true" />}

      {showList && barMounted && (
        <SelectionBar
          data-no-marquee=""
          data-state={chosen.length ? "open" : "closed"}
          role="group"
          aria-label="Selected people"
          ref={barRef}
          onKeyDown={(e) => {
            /* Shift+Tab from the first button goes back to the row you were on, or the first selected row. */
            if (e.key === "Tab" && e.shiftKey && e.target === e.currentTarget.querySelector("button")) {
              const row = rowEl(rowsRef.current[lastIndex.current]?.id ?? "") ?? rowEl(chosen[0]?.id ?? "");
              if (row) {
                e.preventDefault();
                row.focus();
              }
            }
            // Menus and dialogs render in a portal, so only keys pressed on the bar's own controls count.
            if (e.key === "Escape" && e.currentTarget.contains(e.target as Node)) setSelected(new Set());
          }}
        >
          <BarCount role="status" aria-live="polite">
            {lastCount.current} selected
          </BarCount>
          {/* Order: who's selected, then what to do with them (most used first), then the one destructive action on its
              own, then dismiss. Dividers split the groups. Select all is words, not an icon: it widens the selection. */}
          {chosen.length < rows.length && (
            <>
              <WideOnly type="button" $variant="ghost" $size="sm" onClick={() => setSelected(new Set(rows.map((m) => m.id)))}>
                Select all {rows.length}
              </WideOnly>
              <Tooltip content={`Select all ${rows.length}`}>
                <NarrowOnly type="button" $variant="ghost" aria-label={`Select all ${rows.length}`} onClick={() => setSelected(new Set(rows.map((m) => m.id)))}>
                  <Icon icon={ListChecks} size={16} />
                </NarrowOnly>
              </Tooltip>
            </>
          )}
          <BarDivider aria-hidden="true" />
          <BulkTagsPopover
            people={target}
            allTags={allTags}
            tagColors={tagColors}
            lab={lab}
            onToggle={({ tag, action }) => (action === "add" ? tagPeople([tag], target, true) : removeTags([tag], target, true))}
            onClose={flushBulkTags}
          >
            <BarTagsButton />
          </BulkTagsPopover>
          <Tooltip content="Copy email addresses">
            <BarIconButton type="button" $variant="ghost" aria-label="Copy email addresses" onClick={() => copyEmails(target)}>
              <Icon icon={Copy} size={16} />
            </BarIconButton>
          </Tooltip>
          <Tooltip content="Download as spreadsheet">
            <BarIconButton type="button" $variant="ghost" aria-label="Download as spreadsheet" onClick={() => exportCsv(target)}>
              <Icon icon={Download} size={16} />
            </BarIconButton>
          </Tooltip>
          <BarDivider aria-hidden="true" />
          {/* Unsubscribe and cancel sit with Delete: each changes the people for good, after a confirm. */}
          <DropdownMenu>
            <Tooltip content="More actions" pinOnClick={false}>
              <DropdownMenuTrigger asChild>
                <BarIconButton type="button" $variant="ghost" aria-label="More actions">
                  <Icon icon={MoreHorizontal} size={16} />
                </BarIconButton>
              </DropdownMenuTrigger>
            </Tooltip>
            <DropdownMenuContent align="center" side="top">
              <DropdownMenuItem onSelect={() => askUnsubscribe(target)}>
                <Icon icon={MailX} size={16} />
                Unsubscribe from emails
              </DropdownMenuItem>
              <DropdownMenuItem $variant="danger" onSelect={() => askCancel(target)}>
                <Icon icon={UserX} size={16} />
                Cancel membership
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Tooltip content="Delete">
            <BarIconButton type="button" $variant="ghost" aria-label="Delete" onClick={() => setDialog({ kind: "deleteMany", people: target })}>
              <Icon icon={Trash2} size={16} />
            </BarIconButton>
          </Tooltip>
          <BarDivider aria-hidden="true" />
          <Tooltip content="Clear selection">
            <BarIconButton type="button" $variant="ghost" aria-label="Clear selection" onClick={() => setSelected(new Set())}>
              <Icon icon={X} size={16} />
            </BarIconButton>
          </Tooltip>
        </SelectionBar>
      )}


      <MemberSheet
        member={open}
        open={Boolean(open) || openMissing}
        notFound={openMissing}
        detail={
          real && openRow
            ? {
                loading: !details[openRow.id] && !detailFailed[openRow.id],
                failed: !details[openRow.id] && Boolean(detailFailed[openRow.id]),
                surveyFailed: details[openRow.id]?.survey === null,
                onRetry: () => setDetailFailed((f) => withoutId(f, openRow.id)),
                noteDraft: noteDrafts[openRow.id],
                onNoteDraftShown: () => setNoteDrafts((d) => withoutKey(d, openRow.id)),
              }
            : undefined
        }
        onOpenChange={(o) => !o && closePanel()}
        tagColors={tagColors}
        allTags={allTags}
        today={today}
        onStep={step}
        actions={{
          onSaveNote: (text) => {
            if (!open) return;
            if (text === (open.note?.text ?? "")) return;
            /* No toast: the note is edited in place, so the saved text on screen is the confirmation. */
            if (!real) return update(open.id, (m) => ({ ...m, note: text ? { text, updatedAt: today, by: "Suhanya" } : undefined }));
            /* Real data: the running note is the person's latest stored note; saving it empty deletes it. */
            const id = open.id;
            if (deleting.current.has(id)) return;
            const save = (noteSaves.current.get(id) ?? 0) + 1;
            noteSaves.current.set(id, save);
            const noteId = open.note?.id;
            const before = details[id];
            if (before) {
              const kept = before.member.notes.filter((n) => n.id !== noteId);
              const now = new Date().toISOString();
              const notes = text ? [{ id: noteId ?? "new", body: text, createdAt: now, createdBy: null, editedAt: noteId ? now : null, editedBy: null }, ...kept] : kept;
              setDetails((d) => ({ ...d, [id]: { ...before, member: { ...before.member, notes } } }));
            }
            setNoteDrafts((d) => withoutKey(d, id));
            const latest = () => noteSaves.current.get(id) === save;
            void commit(null, async () => {
              const result = await (noteId ? (text ? editNote(id, noteId, text) : deleteNote(id, noteId)) : addNote(id, text)).catch(() => ({ status: "error" }));
              /* A newer save of this note has started, so this one's outcome changes nothing. */
              return latest() ? result : { status: "superseded" };
            }).then((ok) => {
              if (!latest()) return;
              if (ok) return void fetchDetail(id);
              if (before) setDetails((d) => ({ ...d, [id]: before }));
              setNoteDrafts((d) => ({ ...d, [id]: text }));
              // What's saved is read again: an earlier save of a new note may have landed and given it its id.
              void fetchDetail(id);
            });
          },
          onEditDetails: () => setDialog({ kind: "details" }),
          onUnsubscribe: () => open && askUnsubscribe([open]),
          onCancelMembership: () => open && askCancel([open]),
          /* Real data: only a member can be recorded for; a cancelled person's past manual payments can still be fixed. */
          onRecordPayment: real && open?.cancelledAt ? undefined : () => setDialog({ kind: "payment" }),
          onEditPayment: (payment) => setDialog({ kind: "payment", payment }),
          onDelete: () => setDialog({ kind: "deletePerson" }),
          onSetTags: (tags) => {
            if (!open) return;
            if (tagSession.current && tagSession.current.id !== open.id) flushTagSession();
            /* `before` is the list row, not the panel's merged copy: the snapshot Undo puts back. */
            const before = tagSession.current?.before ?? members.find((m) => m.id === open.id) ?? open;
            tagSession.current = { id: open.id, before, tags };
            /* On screen at once; saved and logged when the editing session commits (flushTagSession). */
            setTags(open.id, tags, false);
          },
          onTagsDone: flushTagSession,
          onCopy: copy,
        }}
      />

      {dialog?.kind === "add" && (
        <AddMemberDialog
          open
          onOpenChange={close}
          emailTaken={(e) => emailTaken(e) && !cancelledWith(e)}
          allTags={allTags}
          tagColors={tagColors}
          /* Real data: no RPC stores a tier or a manual payment yet (docs/launch/gaps/people.md), so both fields are hidden. */
          tiers={real ? undefined : demoTiers}
          payments={!real}
          onSave={(d) => {
            const newTags = d.tags.filter((t) => !(t in tagColors));
            if (newTags.length) setTagColors((c) => ({ ...c, ...Object.fromEntries(newTags.map((t) => [t, undefined])) }));
            /* The new tag names only stay if the save that makes them does. */
            const dropNewTags = () => newTags.length && setTagColors((c) => newTags.reduce((acc, t) => withoutKey(acc, t), c));
            if (real) {
              close();
              void (async () => {
                const result = await addPerson(d.firstName, d.lastName, d.email).catch(() => null);
                const known = result?.status === "error" ? result.data?.personId : undefined;
                if (known && !members.some((x) => x.id === known)) {
                  dropNewTags();
                  setOpenWhenListed(known);
                  return router.refresh();
                }
                if (result?.status !== "success" || !result.data) {
                  dropNewTags();
                  return toast({ title: result?.fieldErrors?.email ?? SAVE_FAILED, tone: "danger" });
                }
                const id = result.data.personId;
                const m: Member = {
                  id,
                  firstName: result.data.firstName ?? d.firstName,
                  lastName: result.data.lastName ?? d.lastName,
                  email: d.email,
                  joinedAt: today,
                  subscribed: result.data.subscribed ?? true,
                  tags: d.tags,
                  payments: [],
                  activity: [],
                  howJoined: "",
                  referrals: [],
                  payPalLive: false,
                };
                const prior = members.find((x) => x.id === id);
                const newOnThem = d.tags.filter((t) => !prior?.tags.includes(t));
                setMembers((list) =>
                  prior
                    ? list.map((x) =>
                        x.id === id
                          ? { ...x, firstName: m.firstName, lastName: m.lastName, subscribed: m.subscribed, cancelledAt: undefined, joinedAt: today, tags: [...x.tags, ...newOnThem] }
                          : x,
                      )
                    : [m, ...list],
                );
                setOpenId(id);
                if (prior) void fetchDetail(id);
                /* Not a delete: the address may be someone SDC already knew (a past member, or intake answers), and a delete would take their history too. Only the membership the add made comes off. */
                const undo = () => removeMember(id);
                const opened = () => setOpenId((o) => (o === id ? null : o));
                /* No Undo for someone with a cancelled membership or a payment on record: remove_member refuses to take those with it. */
                const added = () => {
                  if (prior?.cancelledAt || !result.data?.canUndo) return toast({ title: `Added ${nameOf(m)}` });
                  addUndos.current.set(id, undoable(`Added ${nameOf(m)}`, { before: [], created: [id] }, `Removed ${nameOf(m)}`, opened, undo));
                };
                if (!d.tags.length) return added();
                /* The person is added; their tags are a second save. If it fails, the toast says so and the tags come off. */
                const ok = await commit(null, () => saveTagChanges(d.tags.map((t): [string, string[]] => [t, [id]]), []));
                if (!ok) {
                  update(id, (x) => ({ ...x, tags: x.tags.filter((t) => !newOnThem.includes(t)) }));
                  dropNewTags();
                }
                void fetchDetail(id);
                added();
              })();
              return;
            }
            const prior = cancelledWith(d.email);
            const memberId = prior?.id ?? newId("m");
            const payment: Payment | undefined = d.amount ? { id: newId("p"), amount: d.amount, date: d.joinedAt, method: d.method, tier: d.tier } : undefined;
            const m: Member = {
              id: memberId,
              firstName: d.firstName,
              lastName: d.lastName,
              email: d.email,
              joinedAt: d.joinedAt,
              tier: d.tier,
              subscribed: true,
              tags: [...(prior?.tags ?? []), ...d.tags.filter((t) => !prior?.tags.includes(t))],
              tagAddedAt: d.tags.length ? { ...prior?.tagAddedAt, ...Object.fromEntries(d.tags.map((t) => [t, d.joinedAt])) } : prior?.tagAddedAt,
              payments: [...(payment ? [payment] : []), ...(prior?.payments ?? [])],
              activity: [
                ...(d.tags.length ? [{ id: newId("a"), kind: "tag" as const, title: tagLine(d.tags, []), at: d.joinedAt, detail: "By Suhanya" }] : []),
                { id: newId("a"), kind: "joined", title: joinedTitle({ howJoined: "Added by an admin" }), at: d.joinedAt },
                ...(prior?.activity ?? []),
              ],
              howJoined: "Added by an admin",
              referrals: prior?.referrals ?? [],
            };
            setMembers((list) => [m, ...list.filter((x) => x.id !== memberId)]);
            close();
            setOpenId(m.id);
            undoable(`Added ${nameOf(m)}`, { ...snapshotOf(members, prior ? [prior.id] : []), created: [m.id] }, `Removed ${nameOf(m)}`, () =>
              setOpenId((id) => (id === m.id ? null : id)),
            );
          }}
        />
      )}

      {dialog?.kind === "import" && (
        <ImportMembersDialog
          open
          onOpenChange={close}
          existingEmails={new Set(members.filter((m) => !m.cancelledAt).map((m) => m.email.trim().toLowerCase()).filter(Boolean))}
          knownTags={allTags}
          tiers={real ? undefined : demoTiers}
          onImport={importPeople}
        />
      )}

      {open && dialog?.kind === "details" && (
        <EditDetailsDialog
          open
          onOpenChange={close}
          member={open}
          emailTaken={(e) => emailTaken(e, open.id)}
          tiers={real ? undefined : demoTiers}
          onSave={(d) => {
            const snap = snapshotOf(members, [open.id]);
            if (real) {
              const id = open.id;
              const who = nameOf(open);
              const was: PersonFields = { firstName: open.firstName, lastName: open.lastName, email: open.email };
              const next: PersonFields = { firstName: d.firstName, lastName: d.lastName, email: d.email.trim().toLowerCase() };
              if (next.firstName === was.firstName.trim() && next.lastName === was.lastName.trim() && next.email === was.email.toLowerCase()) return close();
              return (async (): Promise<PersonSaveResult> => {
                const result = await updatePerson(id, next, was).catch(() => null);
                const code = result?.status === "success" ? undefined : (result?.data?.code ?? "failed");
                if (code === "first_name") return { fields: { firstName: "Enter a first name" } };
                if (code === "email") return { fields: { email: "Enter an email like name@example.com" } };
                if (code === "email_taken") return { fields: { email: "Someone else already uses this email" } };
                if (code === "email_refused") return { fields: { email: "We couldn't accept this email. Check it and try again." } };
                if (code === "admin_email_locked") return { fields: { email: "An admin's email can't be changed here." } };
                if (code === "session") return { message: DIALOG_SESSION_EXPIRED };
                if (code === "failed") return { message: DIALOG_SAVE_FAILED };
                close();
                void fetchDetail(id);
                router.refresh();
                if (code) return void toast({ title: SAVE_FAILED, tone: "danger" });
                if (result?.data?.unchanged) return;
                update(id, (m) => ({ ...m, ...next }));
                /* No Undo for an edit whose side effects can't be put back exactly (update_person says which). */
                if (result?.data?.final) return void toast({ title: `Updated ${who}'s details` });
                undoable(
                  `Updated ${who}'s details`,
                  snap,
                  `Restored ${who}'s previous details`,
                  undefined,
                  () =>
                    undoPersonUpdate(id, next)
                      .catch(() => ({ status: "error" }))
                      .then((undone) => {
                        void fetchDetail(id);
                        router.refresh();
                        return undone;
                      }),
                  false,
                );
              })();
            }
            update(open.id, (m) => {
              /* Activity keeps a line for a changed name or email (PM, 28 Nov), with what it was. */
              const oldName = [m.firstName, m.lastName].filter(Boolean).join(" ");
              const newName = [d.firstName, d.lastName].filter(Boolean).join(" ");
              const lines: ActivityItem[] = [
                ...(newName !== oldName ? [{ id: newId("a"), kind: "status" as const, title: "Name edited", at: today, detail: `Was ${oldName || "blank"} · By Suhanya` }] : []),
                ...(d.email.trim().toLowerCase() !== m.email.trim().toLowerCase()
                  ? [{ id: newId("a"), kind: "status" as const, title: "Email edited", at: today, detail: `Was ${m.email} · By Suhanya` }]
                  : []),
              ];
              return { ...m, ...d, activity: [...lines, ...m.activity] };
            });
            close();
            undoable(`Updated ${nameOf(open)}'s details`, snap, `Restored ${nameOf(open)}'s previous details`);
          }}
        />
      )}

      {open && dialog?.kind === "payment" && (
        <PaymentDialog
          open
          onOpenChange={close}
          member={open}
          tiers={real ? paymentTiers(open, dialog.payment) : demoTiers}
          gifts={!real}
          today={real ? localDay(new Date().toISOString()) : TODAY}
          initial={dialog.payment ? { ...dialog.payment, note: dialog.payment.note ?? "" } : undefined}
          onDelete={() => dialog.payment && setDialog({ kind: "deletePayment", payment: dialog.payment })}
          onSave={(d) => {
            const editing = dialog.payment;
            const snap = snapshotOf(members, [open.id]);
            if (real) {
              const id = open.id;
              const who = nameOf(open);
              const input: ManualPaymentInput = {
                amount: d.amount,
                date: d.date,
                method: d.method as ManualMethod,
                tierId: d.tier ? d.tier.id : initial?.tiers ? null : (editing?.tier?.id ?? null),
                note: d.note,
              };
              return (async (): Promise<PaymentSaveResult> => {
                if (editing) {
                  const before = manualInput(editing);
                  const result = await updateManualPayment(editing.id, input, before).catch(() => null);
                  const refused = paymentRefused(id, result);
                  if (refused) return refused;
                  close();
                  undoable(
                    `Updated ${who}'s payment`,
                    snap,
                    `Restored the ${cad(editing.amount)} payment`,
                    undefined,
                    () => afterPaymentUndo(id, updateManualPayment(editing.id, before, input)),
                    false,
                    () => !deletedPayments.current.has(editing.id),
                  );
                } else {
                  /* Withdrawn before the save is sent: Ctrl/Cmd+Z while it's in flight mustn't undo the add under the payment. */
                  addUndos.current.get(id)?.();
                  addUndos.current.delete(id);
                  const result = await recordManualPayment(id, input).catch(() => null);
                  const refused = paymentRefused(id, result);
                  if (refused) return refused;
                  close();
                  const paymentId = result?.data?.paymentId;
                  if (!paymentId) return;
                  undoable(
                    `Recorded ${cad(d.amount)}`,
                    snap,
                    `Removed the ${cad(d.amount)} payment`,
                    undefined,
                    () => afterPaymentUndo(id, deleteManualPayment(paymentId)),
                    false,
                    () => !deletedPayments.current.has(paymentId),
                  );
                }
              })();
            }
            if (editing) {
              update(open.id, (m) => {
                /* A gift has no tier. The row in Activity simply updates: no separate "edited" line. */
                const payments = m.payments.map((p) =>
                  p.id === editing.id ? { ...p, amount: d.amount, date: d.date, method: d.method, note: d.note || undefined, tier: editing.gift ? undefined : d.tier } : p,
                );
                /* Only their latest payment for their own membership sets their tier (Payments does the same). */
                const latest = payments.filter((p) => !p.gift && !p.chargeback).reduce<Payment | undefined>((a, p) => (!a || p.date > a.date ? p : a), undefined);
                return { ...m, tier: latest?.id === editing.id ? (d.tier ?? m.tier) : m.tier, payments };
              });
              undoable(`Updated ${nameOf(open)}'s payment`, snap, `Restored the ${cad(editing.amount)} payment`);
            } else {
              const payment: Payment = { id: newId("p"), amount: d.amount, date: d.date, method: d.method, note: d.note || undefined, gift: d.gift || undefined, tier: d.tier };
              /* The payment's tier becomes theirs, so manual payers count under a tier on Payments. */
              update(open.id, (m) => ({ ...m, tier: d.tier ?? m.tier, payments: [payment, ...m.payments] }));
              undoable(`Recorded ${cad(d.amount)}`, snap, `Removed the ${cad(d.amount)} payment`);
            }
            close();
          }}
        />
      )}

      {open && dialog?.kind === "deletePayment" && (
        <ConfirmDialog
          open
          onOpenChange={close}
          title={`Delete the ${cad(dialog.payment.amount)} payment?`}
          /* Real data has no Undo for this, so it says so in the words the Join page uses. */
          description={`${nameOf(open)}'s lifetime contribution goes down by ${cad(dialog.payment.amount)}${real ? ". This can't be undone." : ""}`}
          confirm="Delete payment"
          onConfirm={() => {
            const snap = snapshotOf(members, [open.id]);
            const gone = dialog.payment;
            close();
            const undone = `Restored the ${cad(gone.amount)} payment`;
            if (real) {
              const id = open.id;
              void (async () => {
                const result = await deleteManualPayment(gone.id).catch(() => null);
                if (result?.status === "success") deletedPayments.current.add(gone.id);
                void fetchDetail(id);
                router.refresh();
                toast(result?.status === "success" ? { title: `Deleted the ${cad(gone.amount)} payment` } : { title: SAVE_FAILED, tone: "danger" });
              })();
              return;
            }
            update(open.id, (m) => ({ ...m, payments: m.payments.filter((p) => p.id !== gone.id) }));
            undoable(`Deleted the ${cad(gone.amount)} payment`, snap, undone);
          }}
        />
      )}

      {open && dialog?.kind === "deletePerson" && (
        <DeletePeopleDialog
          open
          onOpenChange={close}
          people={[open]}
          onConfirm={() => {
            deletePeople([open]);
            close();
          }}
        />
      )}

      {dialog?.kind === "deleteMany" && (
        <DeletePeopleDialog
          open
          onOpenChange={close}
          people={dialog.people}
          onConfirm={() => {
            deletePeople(dialog.people);
            close();
          }}
        />
      )}

      {dialog?.kind === "unsubscribe" && (
        <UnsubscribePeopleDialog
          open
          onOpenChange={close}
          people={dialog.people}
          skipped={dialog.skipped}
          onConfirm={() => {
            unsubscribePeople(dialog.people);
            close();
          }}
        />
      )}

      {dialog?.kind === "cancel" && (
        <CancelMembershipDialog
          open
          onOpenChange={close}
          people={dialog.people}
          skipped={dialog.skipped}
          onConfirm={() => {
            cancelMemberships(dialog.people);
            close();
          }}
        />
      )}
      <MarqueeOverlay box={marqueeBox} />
    </ListPage>
    </>
  );
}
