"use client";

import * as React from "react";
import Link from "next/link";
import { styled } from "next-yak";
import { BadgeCheck, Ban, CircleAlert, RotateCw, Trash2, Users, Zap, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ColorSwatchPicker } from "@/components/ui/ColorSwatchPicker";
import { DisabledReason } from "@/components/ui/DisabledReason";
import { Tooltip } from "@/components/ui/Tooltip";
import { ErrorIcon } from "@/components/ui/Field";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/HoverCard";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/Input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/Popover";
import { TAG_COLORS, tagColorStyle } from "@/components/ui/Tag";
import { TAG_ROLES, type TagEmailUse, type TagRole } from "@/features/tags/usage";
import { DEMO_DATA } from "@/lib/demoData";
import { automaticEmailHref, peopleHref } from "@/lib/links";
import { MAX_TAG_NAME, tagKey } from "@/lib/tagMatch";
import { colorName, type TagColor, type TagItem } from "./data";

/* ---------- copy ---------- */

/** People's tag picker says this for a name that's taken. */
export const NAME_TAKEN = "A tag with this name already exists. Choose another name.";
/** delete_tag refuses (in_use) while any automatic email outside the trash starts from the tag or has it in a condition. */
export const IN_USE = "An automatic email uses this tag, so it can't be deleted";
const inUseBy = (n: number) => (n === 1 ? IN_USE : "Automatic emails use this tag, so it can't be deleted");

/** How each role reads, with the email editor's own words and icons (Exclude is Ban, the editor's exclude pill). */
export const ROLE: Record<TagRole, { label: string; icon: LucideIcon }> = {
  starts: { label: "Starts when added", icon: Zap },
  only: { label: "Send to", icon: Users },
  require: { label: "Must have", icon: BadgeCheck },
  never: { label: "Exclude", icon: Ban },
};

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-CA")} ${n === 1 ? one : many}`;

/**
 * People's link for everyone with this tag (src/lib/links.ts). The count
 * includes unsubscribed (and, on the demo, cancelled) people while People shows subscribed people by default, so the
 * link ticks every membership People offers and lists the same people the count counts.
 */
const EVERY_MEMBERSHIP = DEMO_DATA ? ["subscribed", "unsubscribed", "cancelled"] : ["subscribed", "unsubscribed"];
export const tagPeopleHref = (name: string) => peopleHref({ tags: [name], membership: EVERY_MEMBERSHIP });

/* Real data stores grey as `stone`, so Stone is only offered on the demo. */
export const PICKER_COLORS = TAG_COLORS.filter((c) => DEMO_DATA || c !== "stone");

/** Emails by role, in the roles' order, with how many. */
function roleCounts(uses: TagEmailUse[]) {
  const counts = new Map<TagRole, number>();
  for (const u of uses) counts.set(u.role, (counts.get(u.role) ?? 0) + 1);
  return TAG_ROLES.filter((r) => counts.has(r)).map((r) => [r, counts.get(r)!] as const);
}

function emailsText(uses: TagEmailUse[]) {
  return roleCounts(uses)
    .map(([role, n]) => `${ROLE[role].label}: ${plural(n, "automatic email")}`)
    .join(", ");
}

const sameName = (a: string, b: string) => tagKey(a) === tagKey(b);

/* ---------- the grid of cards ---------- */

export const Grid = styled.ul`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, calc(var(--space-8) * 3.5)), 1fr));
  gap: var(--space-2);
  min-width: 0;
  margin: 0;
  padding: 0;
  list-style: none;
  transition:
    opacity var(--duration) var(--ease-out),
    filter var(--duration) var(--ease-out);

  &[aria-busy="true"] {
    opacity: 0.6;
  }
  /* A recoloured or renamed tag is moving to its new place: the grid softens for a moment, the order changes under
     the blur, then it clears. Nothing slides. Reduced motion skips this in TagsScreen. */
  &[data-settling] {
    opacity: 0.6;
    filter: blur(calc(var(--overlay-blur) / 3));
  }
`;

/*
 * A card tinted with its tag's own colour; the name carries the colour's text tone. The card's own surface is the
 * colour button (under everything else), so a click on its empty area opens the colours; the name, the people count,
 * the email icons and delete sit above it and take their own clicks.
 */
const CardRoot = styled.li`
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: var(--space-2);
  min-width: 0;
  padding: var(--space-3);
  border-radius: var(--radius-lg);
  background: var(--pill-bg, var(--color-surface));
  font-size: var(--text-sm);
  font-weight: var(--weight-regular);
  line-height: var(--leading-ui);
  transition: box-shadow calc(var(--duration-slow) * 2) var(--ease-in);

  /* The tag that just moved: a ring in its own colour with a soft glow, fading out after a second. With reduced motion
     the global rule drops the fade, so the ring shows still for the same second. */
  &[data-glow] {
    box-shadow:
      0 0 0 1px var(--pill-fg, var(--color-border-strong)),
      0 0 var(--space-4) color-mix(in srgb, var(--pill-fg, var(--color-text-muted)) 30%, transparent);
    transition-duration: var(--duration-slow);
    transition-timing-function: var(--ease-out);
  }

  /* Clicks on the content's empty space fall through to the colour button underneath. */
  &[data-pickable] [data-content] {
    pointer-events: none;
  }
  &[data-pickable] [data-content] :is(a, button, input) {
    pointer-events: auto;
  }

  /* Delete shows on the card's hover and focus; always there on touch and small screens, and always reachable by Tab. */
  @media (hover: hover) and (min-width: 768px) {
    &:not(:hover):not(:focus-within) [data-reveal] {
      opacity: 0;
    }
  }
`;

/* The name, kept clear of the delete button in the corner. */
const NameCell = styled.div`
  position: relative;
  z-index: var(--z-raised);
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  min-width: 0;
  padding-right: var(--space-6);
`;

/* People and emails, at the card's foot, on one line. */
const CardMeta = styled.div`
  position: relative;
  z-index: var(--z-raised);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1) var(--space-3);
  min-width: 0;
  min-height: var(--pill-height);
  margin-top: auto;
  color: var(--color-text-muted);
`;

/* Delete, in the card's top-right corner: out of the flow, so showing it never moves anything. */
const Corner = styled.span`
  position: absolute;
  z-index: var(--z-raised);
  top: var(--space-1);
  right: var(--space-1);
  display: inline-flex;
  transition: opacity var(--duration-fast) var(--ease-out);
`;

/* ---------- colour ---------- */

const IconButton = styled(Button)`
  && {
    width: var(--space-6);
    padding: 0;
  }
`;

/* The card's surface as a button: fills the card, shows the kit's focus ring around it, a light hover fill. */
const Surface = styled(Button)`
  && {
    position: absolute;
    inset: 0;
    width: auto;
    height: auto;
    padding: 0;
    border-radius: var(--radius-lg);
    background: transparent;
  }
  /* A step darker in the card's own colour; grey cards keep the kit's hover fill. */
  &&:hover:not(:disabled) {
    background: var(--pill-bg-strong, var(--color-bg-hover));
  }
`;

const SwatchPopover = styled(PopoverContent)`
  && {
    width: auto;
  }
`;

function ColourSurface({
  tag,
  onRecolor,
  onOpen,
  onClose,
}: {
  tag: TagItem;
  onRecolor: (color: TagColor) => Promise<void> | void;
  onOpen: () => void;
  /** Gets the last colour's save, so the order settles only once it's kept or put back. */
  onClose: (saving: Promise<void> | void) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const saving = React.useRef<Promise<void> | void>(undefined);
  function change(next: boolean) {
    if (next === open) return;
    setOpen(next);
    if (next) {
      saving.current = undefined;
      onOpen();
    } else onClose(saving.current);
  }
  return (
    <Popover open={open} onOpenChange={change}>
      <PopoverTrigger asChild>
        <Surface type="button" $variant="ghost" $size="sm" aria-label={`Change colour of ${tag.name}. ${colorName(tag.color)}`} />
      </PopoverTrigger>
      <SwatchPopover align="start" side="bottom" showArrow={false} showClose={false} aria-label={`Colour of ${tag.name}`}>
        <ColorSwatchPicker
          aria-label="Colour"
          value={tag.color}
          colors={PICKER_COLORS}
          onValueChange={(c) => {
            saving.current = onRecolor(c);
            change(false);
          }}
        />
      </SwatchPopover>
    </Popover>
  );
}

/* ---------- name, edited in place ---------- */

/*
 * The name is the text box: no border, fill or line in any state, so only the text cursor says it's editable. A click
 * shows the caret where it lands; arriving by keyboard shows the kit's text ring (--focus-ring-text, AGENTS rule 8).
 * Sized to the name where the browser can, so the text cursor only shows over the name.
 */
const NameInput = styled(Input)`
  && {
    display: block;
    max-width: 100%;
  }
  && > input {
    width: auto;
    max-width: 100%;
    height: auto;
    /* A 24px target (WCAG 2.2 target size), the text still looks the same size. */
    min-height: var(--space-5);
    padding: 0 var(--space-1);
    margin-left: calc(var(--space-1) * -1);
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    box-shadow: none;
    color: var(--pill-fg, var(--color-text));
    font-size: var(--text-sm);
    font-weight: var(--weight-regular);
    line-height: var(--leading-ui);
    text-overflow: ellipsis;
    field-sizing: content;
  }
  @supports not (field-sizing: content) {
    && > input {
      width: 100%;
    }
  }
  && > input:focus,
  && > input:focus-visible {
    box-shadow: var(--focus-ring-text);
  }
  && > input[aria-invalid="true"]:focus {
    box-shadow: var(--focus-ring-text-invalid);
  }
  && > input:disabled {
    background: transparent;
    background-image: none;
  }
  /* The error line below carries the icon. */
  && > span {
    display: none;
  }
`;

const NameError = styled.span`
  display: flex;
  padding: 0 var(--space-1);
  align-items: flex-start;
  gap: var(--space-1);
  color: var(--color-danger);
  overflow-wrap: anywhere;
`;

function Name({
  tag,
  names,
  offline,
  onRename,
}: {
  tag: TagItem;
  names: string[];
  offline: string | null;
  onRename: (to: string) => Promise<string | null>;
}) {
  const [draft, setDraft] = React.useState(tag.name);
  const [error, setError] = React.useState<string | null>(null);
  const cancelled = React.useRef(false);
  const errorId = React.useId();

  /* An Undo (or a save that failed) changes the name from outside: the box follows. */
  const [seenName, setSeenName] = React.useState(tag.name);
  if (tag.name !== seenName) {
    setSeenName(tag.name);
    setDraft(tag.name);
    setError(null);
  }

  async function save() {
    const next = draft.trim();
    if (!next || next === tag.name) {
      setDraft(tag.name);
      setError(null);
      return;
    }
    if (names.some((n) => n !== tag.name && sameName(n, next))) return setError(NAME_TAKEN);
    setError(null);
    const failed = await onRename(next);
    if (failed) setError(failed);
  }

  if (offline) {
    return (
      <NameCell data-content="">
        <DisabledReason reason={offline}>
          <NameInput aria-label={`Rename ${tag.name}`} value={tag.name} disabled />
        </DisabledReason>
      </NameCell>
    );
  }

  return (
    <NameCell data-content="">
      <NameInput
        aria-label={`Rename ${tag.name}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        autoComplete="off"
        spellCheck={false}
        maxLength={MAX_TAG_NAME}
        value={draft}
        onChange={(e) => {
          cancelled.current = false;
          setDraft(e.target.value);
          if (error) setError(null);
        }}
        onFocus={() => {
          cancelled.current = false;
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            void save();
          } else if (e.key === "Escape") {
            e.preventDefault();
            cancelled.current = true;
            setDraft(tag.name);
            setError(null);
          }
        }}
        onBlur={() => {
          if (!cancelled.current) void save();
        }}
      />
      {error && (
        <NameError id={errorId}>
          <ErrorIcon />
          {error}
        </NameError>
      )}
    </NameCell>
  );
}

/* ---------- people ---------- */

const PeopleLink = styled(Link)`
  color: var(--color-text-muted);
  text-decoration: none;
  text-underline-offset: 2px;
  border-radius: var(--radius-sm);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  /* A 24px target (WCAG 2.2 target size). */
  display: inline-flex;
  align-items: center;
  min-height: var(--space-5);

  &:hover {
    color: var(--color-text);
    text-decoration: underline;
  }
  &:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
  }
`;

const Quiet = styled.span`
  color: var(--color-text-muted);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
`;

/* ---------- automatic emails ---------- */

const RoleCounts = styled(Button)`
  && {
    gap: var(--space-3);
    height: var(--pill-height);
    min-height: 0;
    font-size: var(--text-sm);
    line-height: var(--leading-ui);
    padding: 0 var(--space-1);
    margin-left: calc(var(--space-1) * -1);
    color: var(--color-text-muted);
    font-weight: var(--weight-regular);
    font-variant-numeric: tabular-nums;
  }
  &&:hover:not(:disabled):not([aria-disabled="true"]) {
    color: var(--color-text);
    background: var(--pill-bg-strong, var(--color-bg-hover));
  }
`;

const RoleCount = styled.span`
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
`;

/* Bleeds into the hover card's padding so rows can fill edge to edge; scrolls down only, never sideways. */
const Card = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  min-width: 0;
  max-height: min(60vh, calc(var(--space-8) * 6));
  margin: 0 calc(var(--space-3) * -1);
  overflow-x: hidden;
  overflow-y: auto;
`;

const RoleHead = styled.h3`
  display: flex;
  align-items: center;
  gap: var(--space-1);
  margin: 0;
  padding: 0 var(--space-3) var(--space-1);
  font-size: var(--text-sm);
  font-weight: var(--weight-regular);
  line-height: var(--leading-ui);
  color: var(--color-text-muted);
`;

/* Rows split by hairlines, as on the Automatic emails list. */
const Emails = styled.ul`
  display: flex;
  flex-direction: column;
  min-width: 0;
  margin: 0;
  padding: 0;
  list-style: none;

  & > li + li {
    border-top: 1px solid var(--color-border);
  }
`;

/* The automatic emails list's row: the name, and its description on one line under it. */
const EmailRow = styled(Link)`
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  min-width: 0;
  padding: var(--space-2) var(--space-3);
  color: var(--color-text);
  text-decoration: none;

  &:hover {
    background: var(--color-bg-hover);
  }
  &:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring-inset);
  }
`;

const EmailName = styled.span`
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-width: 0;
  font-size: var(--text-sm);
  line-height: var(--leading-ui);

  & > span:first-child {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`;

const EmailDescription = styled.span`
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--text-sm);
  line-height: var(--leading-body);
  color: var(--color-text-muted);
`;

/**
 * The role icons with counts. Hover or focus opens a card listing the emails by role; from the keyboard, Enter or
 * Down moves into the card, Up and Down move between emails, and Escape or Tab past either end comes back.
 */
function EmailsCell({ tag, uses }: { tag: TagItem; uses: TagEmailUse[] }) {
  const [open, setOpen] = React.useState(false);
  const trigger = React.useRef<HTMLButtonElement>(null);
  const card = React.useRef<HTMLDivElement>(null);
  /** Focus is in the card: the trigger's hover-out doesn't close it. */
  const inside = React.useRef(false);
  /** Closed by Escape: stays closed until the trigger is left. */
  const dismissed = React.useRef(false);

  const links = () => Array.from(card.current?.querySelectorAll<HTMLAnchorElement>("a[href]") ?? []);
  function enter() {
    dismissed.current = false;
    setOpen(true);
    /* The card mounts on open: wait a frame for its links. */
    requestAnimationFrame(() => links()[0]?.focus());
  }
  function back() {
    inside.current = false;
    dismissed.current = true;
    setOpen(false);
    trigger.current?.focus();
  }

  return (
    <HoverCard
      open={open}
      onOpenChange={(next) => {
        if (next ? dismissed.current : inside.current) return;
        setOpen(next);
      }}
      openDelay={200}
      closeDelay={150}
    >
      <HoverCardTrigger asChild>
        <RoleCounts
          ref={trigger}
          type="button"
          $variant="ghost"
          $size="sm"
          aria-label={`Automatic emails using ${tag.name}. ${emailsText(uses)}`}
          aria-expanded={open}
          onPointerLeave={() => {
            dismissed.current = false;
          }}
          onBlur={(e) => {
            if (card.current?.contains(e.relatedTarget as Node | null)) return;
            dismissed.current = false;
            setOpen(false);
          }}
          onClick={enter}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              enter();
            } else if (e.key === "Escape" && open) {
              e.preventDefault();
              dismissed.current = true;
              setOpen(false);
            }
          }}
        >
          {roleCounts(uses).map(([role, n]) => (
            <RoleCount key={role}>
              <Icon icon={ROLE[role].icon} size={14} />
              {n}
            </RoleCount>
          ))}
        </RoleCounts>
      </HoverCardTrigger>
      <HoverCardContent align="start" side="bottom">
        <Card
          ref={card}
          onFocus={() => {
            inside.current = true;
          }}
          onBlur={(e) => {
            const to = e.relatedTarget as Node | null;
            if (card.current?.contains(to) || to === trigger.current) return;
            inside.current = false;
            setOpen(false);
          }}
          onKeyDown={(e) => {
            const all = links();
            const at = all.indexOf(document.activeElement as HTMLAnchorElement);
            if (e.key === "Escape" || (e.key === "Tab" && ((e.shiftKey && at === 0) || (!e.shiftKey && at === all.length - 1)))) {
              e.preventDefault();
              back();
            } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              all[Math.min(all.length - 1, Math.max(0, at + (e.key === "ArrowDown" ? 1 : -1)))]?.focus();
            }
          }}
        >
          {TAG_ROLES.filter((role) => uses.some((u) => u.role === role)).map((role) => (
            <section key={role}>
              <RoleHead>
                <Icon icon={ROLE[role].icon} size={14} />
                {ROLE[role].label}
              </RoleHead>
              <Emails>
                {uses
                  .filter((u) => u.role === role)
                  .map((u) => (
                    <li key={u.id}>
                      <EmailRow href={automaticEmailHref(u.id)}>
                        <EmailName>
                          <span>{u.name.trim() || "Untitled automatic email"}</span>
                          {u.draft && <Badge>Draft</Badge>}
                        </EmailName>
                        {u.description?.trim() && <EmailDescription>{u.description.trim()}</EmailDescription>}
                      </EmailRow>
                    </li>
                  ))}
              </Emails>
            </section>
          ))}
        </Card>
      </HoverCardContent>
    </HoverCard>
  );
}

/* ---------- one tag ---------- */

/* Delete is the card's one destructive control: the danger red, with its light fill on hover. */
const DeleteButton = styled(IconButton)`
  && {
    color: var(--color-danger);
  }
  &&:hover:not(:disabled):not([aria-disabled="true"]) {
    background: var(--color-danger-subtle);
  }
`;

export function TagCard({
  tag,
  uses,
  names,
  offlineReason,
  onRename,
  onRecolor,
  onAskDelete,
  onEditStart,
  onEditEnd,
  glow,
}: {
  tag: TagItem;
  /** The automatic emails using the tag; null when they couldn't load. */
  uses: TagEmailUse[] | null;
  /** Every tag's name, for the duplicate check. */
  names: string[];
  /** Set while offline: why changes are off. */
  offlineReason: (verb: string) => string | null;
  /** Saves the new name. Resolves to the server's error for the name, or null. */
  onRename: (tag: TagItem, to: string) => Promise<string | null>;
  onRecolor: (tag: TagItem, color: TagColor) => Promise<void> | void;
  onAskDelete: (tag: TagItem) => void;
  /** The colour picker opened: hold the order still until it closes. */
  onEditStart: (tag: TagItem) => void;
  /** It closed: move the tag to its place once its colour is saved or put back. */
  onEditEnd: (tag: TagItem, saving: Promise<void> | void) => void;
  /** Just moved: a brief ring in its own colour. */
  glow?: boolean;
}) {
  /* Offline, the card isn't a colour button: rename and delete say why changes are off. */
  const pickable = !offlineReason("change the colour");
  const deleteOff = offlineReason("delete this tag") ?? (uses?.length ? inUseBy(uses.length) : null);
  const deleteLabel = `Delete ${tag.name}`;
  return (
    <CardRoot style={tagColorStyle(tag.color)} data-tag-id={tag.id} data-pickable={pickable ? "" : undefined} data-glow={glow ? "" : undefined}>
      {pickable && (
        <ColourSurface
          tag={tag}
          onRecolor={(c) => (c !== tag.color ? onRecolor(tag, c) : undefined)}
          onOpen={() => onEditStart(tag)}
          onClose={(saving) => onEditEnd(tag, saving)}
        />
      )}
      <Name tag={tag} names={names} offline={offlineReason("rename this tag")} onRename={(to) => onRename(tag, to)} />
      <CardMeta data-content="">
        {tag.people === null ? (
          <Quiet>— people</Quiet>
        ) : tag.people > 0 ? (
          <PeopleLink href={tagPeopleHref(tag.name)} aria-label={`${plural(tag.people, "person", "people")} with ${tag.name}`}>
            {plural(tag.people, "person", "people")}
          </PeopleLink>
        ) : (
          <Quiet>{plural(0, "person", "people")}</Quiet>
        )}
        {uses === null ? <Quiet>—</Quiet> : uses.length > 0 && <EmailsCell tag={tag} uses={uses} />}
      </CardMeta>
      <Corner data-reveal="">
        {deleteOff ? (
          // Dimmed with the reason on hover or focus, no lock icon (PM). aria-disabled keeps it focusable for keyboards.
          <Tooltip content={deleteOff}>
            <DeleteButton
              type="button"
              $variant="ghost"
              $size="sm"
              aria-label={`${deleteLabel}. Unavailable: ${deleteOff}`}
              aria-disabled
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
            >
              <Icon icon={Trash2} size={16} />
            </DeleteButton>
          </Tooltip>
        ) : (
          <DeleteButton
            type="button"
            $variant="ghost"
            $size="sm"
            aria-label={deleteLabel}
            onClick={(e) => {
              e.stopPropagation();
              onAskDelete(tag);
            }}
          >
            <Icon icon={Trash2} size={16} />
          </DeleteButton>
        )}
      </Corner>
    </CardRoot>
  );
}

/* ---------- loading and failing ---------- */

export const VisuallyHidden = styled.span`
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
`;

const Bar = styled.span<{ $width: string }>`
  display: block;
  height: var(--space-3);
  width: ${({ $width }) => $width};
  border-radius: var(--radius-sm);
  background: var(--color-surface);
`;

/* A card's outline: name, then people and emails. */
const GhostCard = styled.li`
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: var(--space-3);
  min-height: calc(var(--space-6) * 2 + var(--space-4));
  padding: var(--space-3);
  border-radius: var(--radius-lg);
  border: 1px solid var(--color-border);
`;

const Slow = styled.p`
  margin: 0 0 var(--space-3);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
`;

const WIDTHS = ["60%", "45%", "70%", "50%", "65%", "40%"];

export function ListLoading({ takingLonger }: { takingLonger: boolean }) {
  const text = takingLonger ? "Still loading. This is taking longer than usual." : "Loading tags";
  return (
    <div aria-busy="true">
      <VisuallyHidden role="status">{text}</VisuallyHidden>
      {takingLonger && <Slow aria-hidden="true">{text}</Slow>}
      <Grid aria-hidden="true">
        {WIDTHS.map((w, i) => (
          <GhostCard key={i}>
            <Bar $width={w} />
            <Bar $width="35%" />
          </GhostCard>
        ))}
      </Grid>
    </div>
  );
}

const FailedLine = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) var(--space-3);
  font-size: var(--text-sm);
  line-height: var(--leading-ui);
  color: var(--color-danger);
`;

/** A part that failed: the danger line with its icon, the message and Try again. */
export function RegionFailed({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <FailedLine role="alert">
      <Icon icon={CircleAlert} size={16} />
      <span>{message}</span>
      <Button type="button" $variant="outline" $size="sm" onClick={onRetry}>
        <Icon icon={RotateCw} size={16} />
        Try again
      </Button>
    </FailedLine>
  );
}
