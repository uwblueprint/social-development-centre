"use client";

import * as React from "react";
import Link from "next/link";
import { styled } from "next-yak";
import { BadgeCheck, CircleAlert, RotateCw, UserMinus, Users, Zap, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { RadioGroup, RadioGroupOption } from "@/components/ui/RadioGroup";
import { TAG_COLORS, Tag, tagColorStyle } from "@/components/ui/Tag";
import type { TagEmailUse, TagRole } from "@/features/tags/usage";
import { DEMO_DATA } from "@/lib/demoData";
import { colorFromKey, colorKey, colorName, type TagColor, type TagItem } from "./data";

/* ---------- copy ---------- */

/** How each role reads, with the email editor's own words and icons for its three conditions. */
export const ROLE: Record<TagRole, { label: string; icon: LucideIcon }> = {
  starts: { label: "Starts when added", icon: Zap },
  only: { label: "Send to", icon: Users },
  require: { label: "Must have", icon: BadgeCheck },
  never: { label: "Exclude", icon: UserMinus },
};

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-CA")} ${n === 1 ? one : many}`;

/**
 * People's link for everyone with this tag: People reads `tags` as a comma list, commas in a name escaped. The count
 * includes unsubscribed (and, on the demo, cancelled) people while People shows subscribed people by default, so the
 * link ticks every membership People offers and lists the same people the count counts.
 */
const EVERY_MEMBERSHIP = DEMO_DATA ? "subscribed,unsubscribed,cancelled" : "subscribed,unsubscribed";
export function peopleHref(name: string) {
  const escaped = name.replace(/%/g, "%25").replace(/,/g, "%2C");
  return `/admin/people?${new URLSearchParams({ tags: escaped, membership: EVERY_MEMBERSHIP })}`;
}

export const emailHref = (id: string) => `/admin/automatic-emails?${new URLSearchParams({ email: id })}`;

/* ---------- colour choice ---------- */

/* Grey first, as People's tag manager lists it; real data stores grey as `stone`, so Stone is only offered on the demo. */
export const COLOURS: { value: TagColor; key: string; label: string }[] = [
  { value: undefined, key: "grey", label: "Grey" },
  ...TAG_COLORS.filter((c) => DEMO_DATA || c !== "stone").map((c) => ({ value: c, key: colorKey(c), label: colorName(c) })),
];

/* The kit's radio rows, laid out as a grid so every colour shows at once. */
const ColourGrid = styled(RadioGroup)`
  && {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(calc(var(--space-8) * 2), 1fr));
    gap: 0 var(--space-1);
  }
`;

export function ColourPicker({
  value,
  onChange,
  labelledBy,
  disabledReason,
}: {
  value: TagColor;
  onChange: (color: TagColor) => void;
  labelledBy: string;
  /** Set while changes can't be saved (offline). */
  disabledReason?: string | null;
}) {
  return (
    <ColourGrid aria-labelledby={labelledBy} value={colorKey(value)} onValueChange={(k) => onChange(colorFromKey(k) ?? undefined)}>
      {COLOURS.map((c) =>
        disabledReason ? (
          <RadioGroupOption key={c.key} value={c.key} label={<Tag color={c.value}>{c.label}</Tag>} disabled disabledReason={disabledReason} />
        ) : (
          <RadioGroupOption key={c.key} value={c.key} label={<Tag color={c.value}>{c.label}</Tag>} />
        ),
      )}
    </ColourGrid>
  );
}

export const GroupLabel = styled.span`
  font-size: var(--text-sm);
  font-weight: var(--weight-medium);
  line-height: var(--leading-ui);
  color: var(--color-text);
`;

/* ---------- the shelf: one colour's tags ---------- */

export const Shelves = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
  min-width: 0;
  transition: opacity var(--duration) var(--ease-out);

  &[aria-busy="true"] {
    opacity: 0.6;
  }
`;

export const Shelf = styled.section`
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  min-width: 0;
`;

export const ShelfHead = styled.h2`
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin: 0;
  font-size: var(--text-sm);
  font-weight: var(--weight-medium);
  line-height: var(--leading-ui);
  color: var(--color-text);
`;

export const Swatch = styled.span`
  flex: none;
  width: var(--space-3);
  height: var(--space-3);
  border-radius: var(--radius-full);
  background: var(--pill-bg-strong, var(--color-secondary));
  box-shadow: inset 0 0 0 1px var(--color-border-strong);
`;

export const Quiet = styled.span`
  color: var(--color-text-muted);
  font-weight: var(--weight-regular);
  font-variant-numeric: tabular-nums;
`;

export const Grid = styled.ul`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, calc(var(--space-8) * 3.5)), 1fr));
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
`;

/* A tile tinted with its tag's own colour: the shelf reads at a glance, and the name carries the colour's text tone. */
const TileButton = styled.button`
  all: unset;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  width: 100%;
  height: 100%;
  min-width: 0;
  padding: var(--space-3);
  border: 1px solid transparent;
  border-radius: var(--radius-lg);
  background: var(--pill-bg, var(--color-surface));
  cursor: pointer;
  transition:
    background-color var(--duration-fast) var(--ease-out),
    border-color var(--duration-fast) var(--ease-out);

  &:hover {
    background: var(--pill-bg-strong, var(--color-bg-hover));
  }
  &:focus-visible {
    box-shadow: var(--focus-ring);
  }
  &[data-open] {
    border-color: var(--color-border-strong);
    background: var(--pill-bg-strong, var(--color-bg-hover));
  }
`;

const TileName = styled.span`
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  overflow-wrap: anywhere;
  font-size: var(--text-sm);
  font-weight: var(--weight-medium);
  line-height: var(--leading-ui);
  color: var(--pill-fg, var(--color-text));
`;

const TileMeta = styled.span`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1) var(--space-3);
  font-size: var(--text-sm);
  line-height: var(--leading-ui);
  color: var(--color-text-muted);
  font-variant-numeric: tabular-nums;
`;

const RoleCount = styled.span`
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
`;

/** Emails by role, in the roles' order, with how many. */
export function roleCounts(uses: TagEmailUse[]) {
  const counts = new Map<TagRole, number>();
  for (const u of uses) counts.set(u.role, (counts.get(u.role) ?? 0) + 1);
  return (Object.keys(ROLE) as TagRole[]).filter((r) => counts.has(r)).map((r) => [r, counts.get(r)!] as const);
}

export function peopleText(people: number | null) {
  return people === null ? "People not available" : plural(people, "person", "people");
}

export function emailsText(uses: TagEmailUse[] | null) {
  if (uses === null) return "Automatic emails not available";
  if (!uses.length) return "No automatic emails";
  return roleCounts(uses)
    .map(([role, n]) => `${ROLE[role].label}: ${plural(n, "automatic email")}`)
    .join(", ");
}

export function TagTile({ tag, uses, open, onOpen }: { tag: TagItem; uses: TagEmailUse[] | null; open: boolean; onOpen: () => void }) {
  return (
    <li>
      <TileButton
        type="button"
        style={tagColorStyle(tag.color)}
        data-open={open ? "" : undefined}
        aria-haspopup="dialog"
        aria-label={`${tag.name}. ${peopleText(tag.people)}. ${emailsText(uses)}`}
        onClick={onOpen}
      >
        <TileName>{tag.name}</TileName>
        <TileMeta aria-hidden="true">
          <span>{tag.people === null ? "— people" : plural(tag.people, "person", "people")}</span>
          {uses === null ? (
            <span>—</span>
          ) : (
            roleCounts(uses).map(([role, n]) => (
              <RoleCount key={role}>
                <Icon icon={ROLE[role].icon} size={14} />
                {n}
              </RoleCount>
            ))
          )}
        </TileMeta>
      </TileButton>
    </li>
  );
}

/* ---------- links ---------- */

export const TextLink = styled(Link)`
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  min-width: 0;
  color: var(--color-text);
  font-size: var(--text-sm);
  text-decoration: underline;
  text-decoration-color: var(--color-border-strong);
  text-underline-offset: 2px;
  border-radius: var(--radius-sm);

  &:hover {
    text-decoration-color: currentColor;
  }
  &:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
  }
`;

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

const GhostTile = styled.li`
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-3);
  border-radius: var(--radius-lg);
  border: 1px solid var(--color-border);
`;

const Slow = styled.p`
  margin: 0;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
`;

export function ShelvesLoading({ takingLonger }: { takingLonger: boolean }) {
  const text = takingLonger ? "Still loading. This is taking longer than usual." : "Loading tags";
  return (
    <Shelves aria-busy="true">
      <VisuallyHidden role="status">{text}</VisuallyHidden>
      {takingLonger && <Slow aria-hidden="true">{text}</Slow>}
      {[4, 3, 2].map((n, s) => (
        <Shelf key={s} aria-hidden="true">
          <Bar $width="calc(var(--space-8) * 1.5)" />
          <Grid>
            {Array.from({ length: n }, (_, i) => (
              <GhostTile key={i}>
                <Bar $width="60%" />
                <Bar $width="35%" />
              </GhostTile>
            ))}
          </Grid>
        </Shelf>
      ))}
    </Shelves>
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

/** A small region that failed: the danger line with its icon, the message and Try again, in the region's place. */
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
