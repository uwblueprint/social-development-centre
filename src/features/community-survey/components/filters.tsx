"use client";

/**
 * The Community survey's filters, in the member directory's pattern (People): a row of outline filter buttons, each
 * opening a popover. Version and Period pick one value from a menu; Tags, Joined and Membership are staged (Cancel /
 * Apply, plus a reset once applied); More filters holds Not tagged and the intake form filters, which join the row
 * when picked. An applied filter gets a light green fill, a green outline and a count (or its value, for Version and
 * Period), so it never reads by colour alone. Narrow screens scroll the row sideways inside itself.
 *
 * Copied from src/app/design/member-directory/MemberDirectory.tsx (FilterRow, FilterButton, CheckList, TagCheckList,
 * JoinedEditor, StagedActions) without the search field and the option counts: the survey has no counts per option yet.
 */
import * as React from "react";
import { styled } from "next-yak";
import { ChevronDown, ChevronLeft, ChevronRight, ListFilter } from "lucide-react";
import { Button, CancelButton } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { DateRuleEditor, formatDateRule } from "@/components/ui/DateRulePicker";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/DropdownMenu";
import { Icon } from "@/components/ui/Icon";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/Popover";
import { RadioGroup, RadioGroupOption } from "@/components/ui/RadioGroup";
import { SearchField } from "@/components/ui/SearchField";
import { Tag, type TagColor } from "@/components/ui/Tag";
import { sortTags } from "@/lib/sortTags";
import {
  DEFAULT_PERIOD,
  MEMBERSHIPS,
  RESPONSE_STATUSES,
  NO_PERSON_FILTERS,
  PERIODS,
  isDefaultMembership,
  type JoinedRule,
  type Membership,
  type Period,
  type PersonFilters,
  type ResponseStatus,
} from "../model";
import { CLEARED_FILTERS, INTAKE_FILTER_CHOICES, isFiltered, type FilterSupport, type IntakeFilterKey, type SurveyView } from "../url";
import { ordinal } from "./responseText";

/* ---------- layout ---------- */

const FilterBox = styled.div`
  min-width: 0;
`;

/* The filter row. On narrow screens it scrolls sideways inside itself, so the page never does.
   The small padding (cancelled by the margin) gives focus rings room inside the scroll box. */
const FilterRow = styled.div`
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: var(--space-2);
  max-width: calc(100% + var(--space-2));
  margin: calc(var(--space-1) * -1);
  padding: var(--space-1);
  overflow-x: auto;
  scrollbar-width: thin;

  & > * {
    flex: none;
  }
`;

/* A filter button at the kit's control height, with the kit's body-size text. */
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

/* ---------- popover contents ---------- */

/* The editor inside a filter's popover: only that filter's control. */
const FilterEditor = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  min-width: 0;
`;

/* Lists in a filter popover sit like a kit menu: rows run to the popover's edges and down to the footer's line. */
const OptionList = styled.div`
  display: flex;
  flex-direction: column;
  margin: 0 calc(var(--space-3) * -1) calc(var(--space-3) * -1);
  max-height: calc(var(--menu-row-height) * 7.5);
  overflow-y: auto;
  /* The wheel scrolls the list, and never hands the scroll on to the page at the list's ends. */
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--color-border-strong) transparent;

  /* Rows keep their height (long answers wrap to two lines) instead of being squeezed into the list's max height. */
  & > * {
    flex: none;
  }
  &[data-scrolls] {
    scrollbar-gutter: stable;
    padding-right: var(--space-1);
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

const OptionsNote = styled.p`
  margin: 0;
  padding: var(--space-1) var(--space-3) var(--space-3);
  font-size: var(--text-xs);
  color: var(--color-text-muted);
`;

/* Cancel on the far left; the reset (when there is one) and Apply on the right. */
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
  clip-path: inset(calc(var(--space-3) * -1) 0 0 0);

  & > [data-cancel] {
    margin-right: auto;
  }
`;

/* The Joined filter: as wide as its calendar, like DateRulePicker's own popover. */
const DatePopover = styled(PopoverContent)`
  &&& {
    width: auto;
    max-width: calc(100vw - var(--space-4) * 2);
  }
`;

/* Long answers need room: about 360px on desktop, the screen width minus the page gutters on phones. */
const WidePopover = styled(PopoverContent)`
  &&& {
    width: min(calc(var(--space-8) * 5.5), calc(100vw - var(--space-4) * 2));
    max-width: calc(100vw - var(--space-4) * 2);
  }
  /* Under the phone's full-width Filters button: the same width as the button. */
  &&&[data-full] {
    width: var(--radix-popover-trigger-width);
  }
  /* Joined opened inside the panel: as wide as its calendar, like its own popover, so the rule switch and the
     calendar share one width. */
  &&&[data-fit] {
    width: auto;
  }
  /* More filters / Filters: never taller than the room on screen (a short phone), scrolling inside, with Cancel and
     Apply stuck to the bottom so they're always in reach. */
  &&&[data-panel] {
    max-height: var(--radix-popover-content-available-height);
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  &&&[data-panel] [data-staged-actions] {
    position: sticky;
    bottom: calc(var(--space-3) * -1);
    z-index: 1;
    margin-bottom: calc(var(--space-3) * -1);
    padding-bottom: var(--space-3);
    background: var(--color-surface-raised);
  }
`;

/* ---------- pieces ---------- */

type ResetAction = { label: string; run: () => void };

export interface FilterOption {
  value: string;
  label: React.ReactNode;
  /** How many people this value would find. Left out where there are no counts. */
  count?: number;
}

/** Whether a list is taller than its box (so it scrolls): measured, since long answers wrap and a row count can't tell. */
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

/** A click anywhere on an option row ticks its box. Clicks on the box or its label already do, so they're left alone. */
function toggleFromRow(e: React.MouseEvent<HTMLElement>) {
  const target = e.target as HTMLElement;
  if (target.closest("button, label")) return;
  e.currentTarget.querySelector<HTMLButtonElement>('button[role="checkbox"]')?.click();
}

function StagedActions({ onReset, onCancel, onApply, overScroll = false }: { onReset?: ResetAction; onCancel: () => void; onApply: () => void; overScroll?: boolean }) {
  return (
    <FilterActions data-staged-actions="" data-over-scroll={overScroll ? "" : undefined}>
      <CancelButton $size="sm" onClick={onCancel} />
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

const toggle = (list: string[], value: string, on: boolean) => (on ? [...list.filter((v) => v !== value), value] : list.filter((v) => v !== value));

function OptionRows({ options, chosen, onToggle }: { options: FilterOption[]; chosen: string[]; onToggle: (value: string, on: boolean) => void }) {
  return options.map((o) => (
    <OptionRow key={o.value} onClick={toggleFromRow}>
      <OptionCheck>
        <Checkbox label={o.label} checked={chosen.includes(o.value)} onCheckedChange={(on) => onToggle(o.value, on === true)} />
      </OptionCheck>
      {o.count !== undefined && <OptionCount>{o.count}</OptionCount>}
    </OptionRow>
  ));
}

/** A staged checkbox list: ticking changes a draft; Apply commits it, Cancel drops it. */
function CheckList({
  label,
  options,
  value,
  onApply,
  onCancel,
  onReset,
}: {
  label: string;
  options: FilterOption[];
  value: string[];
  onApply: (values: string[]) => void;
  onCancel: () => void;
  onReset?: ResetAction;
}) {
  const [listRef, scrolls] = useScrolls<HTMLDivElement>();
  const [chosen, setChosen] = React.useState(value);
  return (
    <FilterEditor role="group" aria-label={label}>
      <OptionList ref={listRef} data-scrolls={scrolls ? "" : undefined}>
        <OptionRows options={options} chosen={chosen} onToggle={(v, on) => setChosen((cur) => toggle(cur, v, on))} />
      </OptionList>
      <StagedActions onReset={onReset} onCancel={onCancel} onApply={() => onApply(chosen)} overScroll={scrolls} />
    </FilterEditor>
  );
}

export interface SurveyTagOption {
  id: string;
  name: string;
  color?: TagColor;
}

/**
 * Tags as a checkbox list (radio buttons when only one can be chosen) under a search box (focused on open), each tag in its colour. Staged: Apply commits, Cancel drops.
 * The tags applied when the popover opened go first, fixed at open, so rows don't jump as you tick.
 */
function TagCheckList({
  label,
  tags,
  value,
  onApply,
  onCancel,
  onReset,
  single = false,
}: {
  label: string;
  tags: SurveyTagOption[];
  value: string[];
  onApply: (ids: string[]) => void;
  onCancel: () => void;
  onReset?: ResetAction;
  /** One tag at most, chosen with radio buttons. */
  single?: boolean;
}) {
  const [query, setQuery] = React.useState("");
  const [listRef, scrolls] = useScrolls<HTMLDivElement>();
  const [chosen, setChosen] = React.useState(value);
  const [applied] = React.useState(() => new Set(value));
  const ordered = React.useMemo(
    () => sortTags(tags, (t) => t.name, (t) => t.color).sort((a, b) => Number(applied.has(b.id)) - Number(applied.has(a.id))),
    [tags, applied],
  );
  const needle = query.trim().toLowerCase();
  const shown = needle ? ordered.filter((t) => t.name.toLowerCase().includes(needle)) : ordered;
  const apply = () => onApply(chosen);
  /* Enter ticks the first match; Enter again (or with nothing new to tick) applies. */
  const onSearchKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const first = needle ? shown[0] : undefined;
    if (first && !chosen.includes(first.id)) setChosen((cur) => (single ? [first.id] : [...cur, first.id]));
    else apply();
  };
  return (
    <FilterEditor>
      <SearchField
        aria-label="Search tags"
        placeholder="Search tags"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onSearch={setQuery}
        onKeyDown={onSearchKey}
        autoFocus
      />
      <OptionList ref={listRef} role={single ? undefined : "group"} aria-label={single ? undefined : label} data-scrolls={scrolls ? "" : undefined}>
        {single ? (
          shown.length > 0 && (
            <RadioGroup aria-label={label} value={chosen[0] ?? ""} onValueChange={(v) => setChosen([v])}>
              {shown.map((t) => (
                <RadioGroupOption key={t.id} value={t.id} label={<Tag color={t.color}>{t.name}</Tag>} />
              ))}
            </RadioGroup>
          )
        ) : (
          <OptionRows
            options={shown.map((t) => ({ value: t.id, label: <Tag color={t.color}>{t.name}</Tag> }))}
            chosen={chosen}
            onToggle={(v, on) => setChosen((cur) => toggle(cur, v, on))}
          />
        )}
        {!shown.length && <OptionsNote role="status">{tags.length ? "No tags match" : "No tags yet"}</OptionsNote>}
      </OptionList>
      <StagedActions onReset={onReset} onCancel={onCancel} onApply={apply} overScroll={scrolls} />
    </FilterEditor>
  );
}

/** The Joined filter, staged like the tag filters: the button only changes when Apply is pressed. */
function JoinedEditor({ initial, onApply, onCancel, onReset }: { initial: JoinedRule; onApply: (rule: JoinedRule) => void; onCancel: () => void; onReset?: ResetAction }) {
  const [rule, setRule] = React.useState(initial);
  return (
    <FilterEditor>
      <DateRuleEditor label="Joined" value={rule} onValueChange={setRule} />
      <StagedActions onReset={onReset} onCancel={onCancel} onApply={() => onApply(rule)} />
    </FilterEditor>
  );
}

/* ---------- the row ---------- */

const PERIOD_LABEL: Record<Period, string> = { "30d": "Last 30 days", "90d": "Last 90 days", "12m": "Last 12 months", all: "All time" };
const MEMBERSHIP_LABEL: Record<Membership, string> = { subscribed: "Subscribed", unsubscribed: "Unsubscribed", cancelled: "Cancelled" };

type FilterKey = "tags" | "notTags" | "joined" | "membership" | IntakeFilterKey;

/** The filter buttons' names. The intake form filters and Not tagged live behind More filters. */
const FILTER_LABEL: Record<FilterKey, string> = {
  tags: "Tags",
  notTags: "Not tagged",
  joined: "Joined",
  membership: "Membership",
  interests: "Interests",
  ways: "Ways to help",
  location: "Location",
  availability: "Availability",
};
const QUICK_FILTERS: FilterKey[] = ["tags", "joined", "membership"];
const INTAKE_FILTERS: IntakeFilterKey[] = ["interests", "ways", "location", "availability"];
const MORE_FILTERS: FilterKey[] = ["notTags", ...INTAKE_FILTERS];

function isApplied(key: FilterKey, f: PersonFilters) {
  if (key === "joined") return Boolean(f.joined.from || f.joined.to);
  if (key === "membership") return !isDefaultMembership(f.membership);
  return f[key].length > 0;
}

/** "A", "A or B", "A, B or C": the choices in plain words. */
const joinWords = (values: string[], word: "or" | "and") => (values.length < 2 ? values.join("") : `${values.slice(0, -1).join(", ")} ${word} ${values[values.length - 1]}`);

/** A single-choice filter (Version, Period): a menu that applies at once. Applied, the button says its value. */
function ChoiceFilter<T extends string>({
  label,
  options,
  value,
  fallback,
  onChange,
  buttonRef,
  alwaysNamed = false,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  fallback: T;
  onChange: (value: T) => void;
  buttonRef?: React.Ref<HTMLButtonElement>;
  /** Always applied: the button shows its value and the applied fill even at the default. */
  alwaysNamed?: boolean;
}) {
  // Version always narrows the numbers to one version, so it always reads as applied and names its value ("Version 3").
  const active = alwaysNamed || value !== fallback;
  const chosen = options.find((o) => o.value === value)?.label ?? "";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <FilterButton ref={buttonRef} type="button" $variant="outline" data-applied={active ? "" : undefined} aria-label={active ? `${label}, applied: ${chosen}` : undefined}>
          {active ? chosen : label}
          <Icon icon={ChevronDown} size={14} />
        </FilterButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" aria-label={label}>
        <DropdownMenuRadioGroup value={value} onValueChange={(next) => onChange(next as T)}>
          {options.map((o) => (
            <DropdownMenuRadioItem key={o.value} value={o.value}>
              {o.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The Responses tab's own filters (its column filters), offered in the panel when the table gives way to the list. */
type ResponseKey = "status" | "nth";
/** A filter that can sit in the row. */
type RowKey = "version" | "period" | FilterKey;
type AnyKey = RowKey | ResponseKey;

/** The labels the Responses table's Status and Invite column filters use. */
const STATUS_LABEL: Record<ResponseStatus, string> = { finished: "Finished", unfinished: "Stopped" };
/** At least this many invite numbers to pick from, as in the Responses table's Invite filter. */
const NTH_MIN_OPTIONS = 4;

/** Below this width the Responses table becomes a list, without its column filters. */
const LIST_QUERY = "(max-width: 767px)";
const subscribeList = (onChange: () => void) => {
  const query = window.matchMedia(LIST_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};
const useListWidth = () =>
  React.useSyncExternalStore(
    subscribeList,
    () => window.matchMedia(LIST_QUERY).matches,
    () => false,
  );

/** Below this width the row becomes one full-width Filters button. */
const PHONE_WIDTH = 480;

/**
 * How many filter buttons fit in the row, measured from an unseen copy of them, and whether the row is phone-narrow.
 * Room is kept for More filters when anything overflows (or it always shows), and for Clear filters when asked (the
 * row always asks, so Clear filters appearing never pushes a filter out).
 */
function useFit(count: number, clearShown: boolean, moreShown: boolean) {
  const rowRef = React.useRef<HTMLDivElement | null>(null);
  const measureRef = React.useRef<HTMLDivElement | null>(null);
  const [state, setState] = React.useState({ fit: count, phone: false });
  React.useLayoutEffect(() => {
    const row = rowRef.current;
    const measure = measureRef.current;
    if (!row || !measure) return;
    const check = () => {
      const width = row.clientWidth;
      if (width < PHONE_WIDTH) {
        setState((s) => (s.phone ? s : { fit: 0, phone: true }));
        return;
      }
      const gap = parseFloat(getComputedStyle(measure).columnGap) || 0;
      const buttons = [...measure.querySelectorAll<HTMLElement>("[data-measure]")];
      const widthOf = (name: string) => buttons.find((b) => b.dataset.measure === name)?.offsetWidth ?? 0;
      const filters = buttons.filter((b) => b.dataset.measure !== "more" && b.dataset.measure !== "clear").map((b) => b.offsetWidth);
      const clear = clearShown ? widthOf("clear") + gap : 0;
      const total = filters.reduce((sum, w) => sum + w + gap, 0) - gap;
      let fit = filters.length;
      if (moreShown || total + clear > width) {
        const room = width - clear - widthOf("more") - gap;
        let used = 0;
        fit = 0;
        for (const w of filters) {
          if (used + w > room) break;
          used += w + gap;
          fit += 1;
        }
      }
      setState((s) => (s.fit === fit && !s.phone ? s : { fit, phone: false }));
    };
    check();
    const observer = new ResizeObserver(check);
    observer.observe(row);
    observer.observe(measure);
    return () => observer.disconnect();
  }, [count, clearShown, moreShown]);
  return { rowRef, measureRef, ...state };
}

/* The unseen copy of the row used for measuring, inside a box of no size so it never widens the page. */
const MeasureClip = styled.div`
  position: absolute;
  width: 0;
  height: 0;
  overflow: hidden;
  visibility: hidden;
  pointer-events: none;
`;

const MeasureRow = styled.div`
  display: flex;
  width: max-content;
  gap: var(--space-2);
  white-space: nowrap;

  & > * {
    flex: none;
  }
`;

/* More filters, or on a phone the one full-width Filters button. */
const PanelTrigger = styled(FilterButton)<{ $full: boolean }>`
  &&& {
    width: ${({ $full }) => ($full ? "100%" : "auto")};
    justify-content: ${({ $full }) => ($full ? "flex-start" : "center")};
  }
  /* Full width: the count stays beside the name, the arrow goes to the far end. */
  &&& > svg:last-child {
    margin-left: ${({ $full }) => ($full ? "auto" : "0")};
  }
`;

const PanelList = styled.div`
  display: flex;
  flex-direction: column;
  margin: calc(var(--space-1) - var(--space-3));
`;

/* One filter in the panel: its name on the left, what it's set to and an arrow on the right. */
const PanelRow = styled(Button)`
  &&& {
    width: 100%;
    justify-content: space-between;
    height: auto;
    min-height: var(--menu-row-height);
    padding: var(--space-1) var(--space-3);
    border-radius: 0;
    font-weight: var(--weight-regular);
  }
`;

const PanelValue = styled.span`
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  color: var(--color-text-muted);
`;

const PanelHint = styled.span`
  display: inline-flex;
  font-size: var(--text-sm);
`;

const PanelClear = styled.div`
  padding: var(--space-1) var(--space-1) 0;
  border-top: 1px solid var(--color-border);
  margin-top: var(--space-1);
`;

const PanelStack = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  min-width: 0;
`;

const BackRow = styled.div`
  margin: calc(var(--space-1) * -1) 0 0 calc(var(--space-2) * -1);
`;

export function SurveyFilters({
  view,
  tags,
  support = "all",
  latestVersion,
  onChange,
}: {
  view: SurveyView;
  tags: SurveyTagOption[];
  /** Which filters the data honours: with "oneTag", only Version, Period and Tags (one tag) are offered. */
  support?: FilterSupport;
  /** The newest published version, 0 before anything is published (then there's no Version filter). */
  latestVersion: number;
  onChange: (patch: Partial<SurveyView>) => void;
}) {
  const [openFilter, setOpenFilter] = React.useState<FilterKey | null>(null);
  const [panelOpen, setPanelOpen] = React.useState(false);
  /** The filter picked inside More filters / Filters, whose editor shows in the same popover. */
  const [drill, setDrill] = React.useState<AnyKey | null>(null);
  const closePanel = () => {
    setPanelOpen(false);
    setDrill(null);
  };
  const triggers = React.useRef<Partial<Record<FilterKey, HTMLButtonElement | null>>>({});
  const firstButton = React.useRef<HTMLButtonElement | null>(null);
  const moreButton = React.useRef<HTMLButtonElement | null>(null);

  // A tag that was deleted after the link was shared still reads as chosen, and can be unticked.
  const known = new Set(tags.map((t) => t.id));
  const missing = [...new Set([...view.tags, ...view.notTags])].filter((id) => !known.has(id));
  const tagOptions: SurveyTagOption[] = [...tags, ...missing.map((id) => ({ id, name: "A deleted tag" }))];
  const tagName = (id: string) => tags.find((t) => t.id === id)?.name ?? "A deleted tag";
  const choiceLabel = (key: IntakeFilterKey, id: string) => INTAKE_FILTER_CHOICES[key].find((c) => c.id === id)?.label ?? id;

  const versions = latestVersion;
  // A version newer than the newest published (an old or hand-edited link) falls back to the newest.
  const chosenVersion = view.version !== null && view.version <= latestVersion ? view.version : latestVersion;
  // One version at a time: different versions ask different questions, so they don't chart together. Newest first.
  const versionOptions = [
    ...Array.from({ length: versions }, (_, i) => ({ value: String(versions - i), label: `Version ${versions - i}` })),
  ];

  /** What an applied filter says, in full and in plain words, e.g. "Tagged Board or Volunteer". Empty when it isn't applied. */
  function summaryOf(key: FilterKey): string {
    switch (key) {
      case "tags":
        return view.tags.length ? `Tagged ${joinWords(view.tags.map(tagName), view.tagMode === "all" ? "and" : "or")}` : "";
      case "notTags":
        return view.notTags.length ? `Not tagged ${joinWords(view.notTags.map(tagName), "or")}` : "";
      case "membership":
        return isDefaultMembership(view.membership) ? "" : joinWords(MEMBERSHIPS.filter((m) => view.membership.includes(m)).map((m) => MEMBERSHIP_LABEL[m]), "or");
      case "joined": {
        const j = view.joined;
        if (!j.from && !j.to) return "";
        const rule = formatDateRule(j);
        return `Joined ${rule[0].toLowerCase()}${rule.slice(1)}`;
      }
      default:
        return view[key].length ? `${FILTER_LABEL[key]}: ${joinWords(view[key].map((id) => choiceLabel(key, id)), "or")}` : "";
    }
  }
  const appliedCount = (key: FilterKey) => (key === "joined" ? 1 : view[key].length);

  /** After a filter button goes away or the filters clear, focus goes to the nearest button that is left, unless it has moved on. */
  function refocus(key: FilterKey | null) {
    // The button that was pressed (Clear filters) only goes once the new view renders, which can be a while after the
    // click: wait for it to go (up to about a second), then move focus unless it has gone somewhere else.
    const from = document.activeElement;
    let tries = 0;
    const run = () => {
      const active = document.activeElement;
      if (active && active !== document.body && active !== from) return;
      if (active === from && from?.isConnected) {
        if (tries++ < 60) window.setTimeout(run, 16);
        return;
      }
      const fallback = key && !MORE_FILTERS.includes(key) ? triggers.current[key] : key ? moreButton.current : firstButton.current;
      (fallback ?? firstButton.current)?.focus();
    };
    window.setTimeout(run, 0);
  }

  function removeFilter(key: FilterKey) {
    setOpenFilter(null);
    onChange(key === "tags" ? { tags: [], tagMode: "any" } : { [key]: NO_PERSON_FILTERS[key] });
    refocus(key);
  }

  /** Reset for a filter's popover: back to the default, or out of the row for one added from More with nothing chosen. */
  function resetOf(key: FilterKey): ResetAction | undefined {
    if (isApplied(key, view)) return { label: key === "joined" ? "Clear dates" : key === "membership" ? "Show subscribed only" : "Clear filter", run: () => removeFilter(key) };
    if (MORE_FILTERS.includes(key)) return { label: "Remove filter", run: () => removeFilter(key) };
    return undefined;
  }

  function clearAll() {
    setOpenFilter(null);
    onChange(responseKeys.length ? { ...CLEARED_FILTERS, status: null, nth: null } : CLEARED_FILTERS);
    refocus(null);
  }

  const changeOpen = (key: FilterKey, open: boolean) => setOpenFilter((cur) => (open ? key : cur === key ? null : cur));
  const close = (key: FilterKey) => {
    changeOpen(key, false);
    closePanel();
  };
  const apply = (key: FilterKey, patch: Partial<SurveyView>) => {
    onChange(patch);
    close(key);
  };

  function editor(key: FilterKey): React.ReactNode {
    const label = FILTER_LABEL[key];
    switch (key) {
      case "tags":
      case "notTags":
        return (
          <TagCheckList
            label={label}
            tags={tagOptions}
            value={view[key]}
            onApply={(ids) => apply(key, key === "tags" ? { tags: ids, tagMode: ids.length < 2 ? "any" : view.tagMode } : { notTags: ids })}
            onCancel={() => close(key)}
            onReset={resetOf(key)}
            single={key === "tags" && support === "oneTag"}
          />
        );
      case "joined":
        return <JoinedEditor initial={view.joined} onApply={(rule) => apply(key, { joined: rule })} onCancel={() => close(key)} onReset={resetOf(key)} />;
      case "membership":
        return (
          <CheckList
            label={label}
            options={MEMBERSHIPS.map((m) => ({ value: m, label: MEMBERSHIP_LABEL[m] }))}
            value={view.membership}
            onApply={(values) => apply(key, { membership: values.length ? (values as Membership[]) : [...NO_PERSON_FILTERS.membership] })}
            onCancel={() => close(key)}
            onReset={resetOf(key)}
          />
        );
      default:
        return (
          <CheckList
            label={label}
            options={INTAKE_FILTER_CHOICES[key].map((c) => ({ value: c.id, label: c.label }))}
            value={view[key]}
            onApply={(values) => apply(key, { [key]: values })}
            onCancel={() => close(key)}
            onReset={resetOf(key)}
          />
        );
    }
  }

  const popoverProps = { side: "bottom", align: "start", sideOffset: 4, collisionPadding: 16, showClose: false, showArrow: false } as const;
  const showVersion = versions > 0;
  const keys: RowKey[] = [...(showVersion ? (["version"] as const) : []), "period", ...(support === "all" ? [...QUICK_FILTERS, ...MORE_FILTERS] : (["tags"] as const))];
  // Responses as a list (narrow screens) has no column filters, so Status and Invite join the panel.
  const listWidth = useListWidth();
  const responseKeys: ResponseKey[] = view.tab === "responses" && listWidth ? ["status"] : [];
  const labelOf = (key: AnyKey) =>
    key === "version" ? "Version" : key === "period" ? "Period" : key === "status" ? "Status" : key === "nth" ? "Invite" : FILTER_LABEL[key];
  const appliedOf = (key: AnyKey) =>
    key === "version"
      ? true
      : key === "period"
        ? view.period !== DEFAULT_PERIOD
        : key === "status"
          ? view.status !== null
          : key === "nth"
            ? view.nth !== null
            : isApplied(key, view);
  const valueText = (key: AnyKey) =>
    key === "version"
      ? `Version ${chosenVersion}`
      : key === "period"
        ? PERIOD_LABEL[view.period]
        : key === "status"
          ? view.status
            ? STATUS_LABEL[view.status]
            : ""
          : key === "nth"
            ? view.nth
              ? ordinal(view.nth)
              : ""
            : summaryOf(key);
  const isChoice = (key: AnyKey) => key === "version" || key === "period" || key === "status" || key === "nth";
  // Clear filters also clears Status and Invite while they're in the panel, like the Responses tab's own Clear filters.
  const filtered = isFiltered(view) || responseKeys.some(appliedOf);

  // As many filters as fit go in the row, in order; the rest go behind More filters. On a phone, one Filters button holds them all.
  const { rowRef, measureRef, fit, phone } = useFit(keys.length, true, responseKeys.length > 0);
  const inRow = phone ? [] : keys.slice(0, fit);
  const inMore: AnyKey[] = [...(phone ? keys : keys.slice(fit)), ...responseKeys];
  // The newest version is the default, not a filter: it shows its value but isn't counted as applied.
  const hiddenApplied = inMore.filter((key) => (key === "version" ? view.version !== null : appliedOf(key))).length;
  const periodOptions = PERIODS.map((p) => ({ value: p, label: PERIOD_LABEL[p] }));
  const statusOptions = RESPONSE_STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }));
  const nthOptions = Array.from({ length: Math.max(NTH_MIN_OPTIONS, view.nth ?? 0) }, (_, i) => ({ value: String(i + 1), label: ordinal(i + 1) }));

  function rowButton(key: RowKey, index: number) {
    const ref = index === 0 ? firstButton : undefined;
    if (key === "version")
      return (
        <ChoiceFilter
          key="version"
          label="Version"
          buttonRef={ref}
          options={versionOptions}
          value={String(chosenVersion)}
          fallback={String(latestVersion)}
          alwaysNamed
          onChange={(value) => onChange({ version: Number(value) === latestVersion ? null : Number(value) })}
        />
      );
    if (key === "period")
      return (
        <ChoiceFilter key="period" label="Period" buttonRef={ref} options={periodOptions} value={view.period} fallback={DEFAULT_PERIOD} onChange={(period) => onChange({ period })} />
      );
    const summary = summaryOf(key);
    const active = summary !== "";
    const Content = key === "joined" ? DatePopover : key === "membership" ? PopoverContent : WidePopover;
    return (
      <Popover key={key} open={openFilter === key} onOpenChange={(o) => changeOpen(key, o)}>
        <PopoverTrigger asChild>
          <FilterButton
            ref={(el) => {
              triggers.current[key] = el;
              if (index === 0) firstButton.current = el;
            }}
            type="button"
            $variant="outline"
            data-applied={active ? "" : undefined}
            aria-label={active ? `${FILTER_LABEL[key]}, applied: ${summary}` : undefined}
          >
            {FILTER_LABEL[key]}
            {active && <AppliedCount aria-hidden="true">{appliedCount(key)}</AppliedCount>}
            <Icon icon={ChevronDown} size={14} />
          </FilterButton>
        </PopoverTrigger>
        <Content {...popoverProps} aria-label={FILTER_LABEL[key]}>
          {editor(key)}
        </Content>
      </Popover>
    );
  }

  /** Inside More filters / Filters: the list of filters, or one filter's editor after picking it. */
  function panelBody() {
    if (drill) {
      const label = labelOf(drill);
      return (
        <PanelStack>
          <BackRow>
            <Button type="button" $variant="ghost" $size="sm" onClick={() => setDrill(null)}>
              <Icon icon={ChevronLeft} size={14} />
              {label}
            </Button>
          </BackRow>
          {drill === "version" || drill === "period" ? (
            <RadioGroup
              aria-label={label}
              value={drill === "version" ? String(chosenVersion) : view.period}
              onValueChange={(value) => {
                if (drill === "version") onChange({ version: Number(value) === latestVersion ? null : Number(value) });
                else onChange({ period: value as Period });
                closePanel();
              }}
            >
              {(drill === "version" ? versionOptions : periodOptions).map((o) => (
                <RadioGroupOption key={o.value} value={o.value} label={o.label} />
              ))}
            </RadioGroup>
          ) : drill === "status" || drill === "nth" ? (
            <>
              <RadioGroup
                aria-label={label}
                value={(drill === "status" ? view.status : view.nth === null ? null : String(view.nth)) ?? ""}
                onValueChange={(value) => {
                  if (drill === "status") onChange({ status: RESPONSE_STATUSES.find((s) => s === value) ?? null });
                  else onChange({ nth: Number(value) || null });
                  closePanel();
                }}
              >
                {(drill === "status" ? statusOptions : nthOptions).map((o) => (
                  <RadioGroupOption key={o.value} value={o.value} label={o.label} />
                ))}
              </RadioGroup>
              {appliedOf(drill) && (
                <PanelClear>
                  <Button
                    type="button"
                    $variant="ghost"
                    $size="sm"
                    onClick={() => {
                      onChange(drill === "status" ? { status: null } : { nth: null });
                      closePanel();
                    }}
                  >
                    Clear filter
                  </Button>
                </PanelClear>
              )}
            </>
          ) : (
            editor(drill)
          )}
        </PanelStack>
      );
    }
    return (
      <PanelList role="list" aria-label="Filters">
        {inMore.map((key) => {
          const applied = appliedOf(key);
          const choice = isChoice(key);
          return (
            <div role="listitem" key={key}>
              <PanelRow type="button" $variant="ghost" onClick={() => setDrill(key)} aria-label={applied ? `${labelOf(key)}, applied: ${valueText(key)}` : undefined}>
                <span>{labelOf(key)}</span>
                <PanelValue>
                  {applied && <PanelHint>{choice ? valueText(key) : <AppliedCount aria-hidden="true">{appliedCount(key as FilterKey)}</AppliedCount>}</PanelHint>}
                  <Icon icon={ChevronRight} size={14} />
                </PanelValue>
              </PanelRow>
            </div>
          );
        })}
        {phone && filtered && (
          <PanelClear>
            <Button type="button" $variant="ghost" $size="sm" onClick={clearAll}>
              Clear filters
            </Button>
          </PanelClear>
        )}
      </PanelList>
    );
  }

  const panelLabel = phone ? "Filters" : "More filters";

  return (
    <FilterBox ref={rowRef}>
      {/* The same buttons, unseen, so the row knows how wide each one is before choosing what fits. */}
      <MeasureClip aria-hidden="true">
      <MeasureRow ref={measureRef} inert>
        {keys.map((key) => {
          const choice = key === "version" || key === "period";
          return (
            <FilterButton key={key} type="button" $variant="outline" tabIndex={-1} data-measure={key} data-applied={appliedOf(key) ? "" : undefined}>
              {appliedOf(key) && choice ? valueText(key) : labelOf(key)}
              {appliedOf(key) && !choice && <AppliedCount>{appliedCount(key as FilterKey)}</AppliedCount>}
              <Icon icon={ChevronDown} size={14} />
            </FilterButton>
          );
        })}
        <FilterButton type="button" $variant="outline" tabIndex={-1} data-measure="more">
          More filters
          <Icon icon={ChevronDown} size={14} />
        </FilterButton>
        <Button type="button" $variant="secondary" tabIndex={-1} data-measure="clear">
          Clear filters
        </Button>
      </MeasureRow>
      </MeasureClip>
      <FilterRow role="group" aria-label="Filters">
        {inRow.map((key, i) => rowButton(key, i))}
        {inMore.length > 0 && (
          <Popover
            open={panelOpen}
            onOpenChange={(o) => {
              setPanelOpen(o);
              if (!o) setDrill(null);
            }}
          >
            <PopoverTrigger asChild>
              <PanelTrigger
                ref={moreButton}
                type="button"
                $variant="outline"
                $full={phone}
                data-applied={hiddenApplied > 0 ? "" : undefined}
                aria-label={hiddenApplied > 0 ? `${panelLabel}, ${hiddenApplied} applied` : undefined}
              >
                {phone && <Icon icon={ListFilter} size={16} />}
                {panelLabel}
                {hiddenApplied > 0 && <AppliedCount aria-hidden="true">{hiddenApplied}</AppliedCount>}
                <Icon icon={ChevronDown} size={14} />
              </PanelTrigger>
            </PopoverTrigger>
            <WidePopover
              {...popoverProps}
              aria-label={panelLabel}
              data-panel=""
              data-full={phone && drill !== "joined" ? "" : undefined}
              data-fit={drill === "joined" ? "" : undefined}
            >
              {panelBody()}
            </WidePopover>
          </Popover>
        )}
        {!phone && filtered && (
          <Button type="button" $variant="secondary" onClick={clearAll}>
            Clear filters
          </Button>
        )}
      </FilterRow>
    </FilterBox>
  );
}
