"use client";

import * as React from "react";
import { styled } from "next-yak";
import { CircleAlert, Info, Plus, RotateCw, Trash2 } from "lucide-react";
import { ListPageHeader } from "@/components/patterns/ListPage";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogActions,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/AlertDialog";
import { Button, CancelButton } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { Icon } from "@/components/ui/Icon";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/components/ui/Toast";
import { Tooltip } from "@/components/ui/Tooltip";
import { CommunityPhotoControls, type PhotoUpload } from "./PhotoControls";
import { samePhoto, type CommunityPhoto } from "./communityPhoto";
import { CountedInput } from "./CountedInput";
import { IconPicker } from "./IconPicker";
import {
  LIMITS,
  sameContent,
  sameTiers,
  tierDrafts,
  tierPrice,
  toPublish,
  validate,
  validateTiers,
  type ActionResult,
  type FieldKey,
  type JoinPageContent,
  type JoinPageDraft,
  type JoinPageItem,
  type OfferedTier,
  type TierDraft,
} from "./model";

/*
 * The Join page section (/admin/join-page): the join page's heading, subheading, benefits, "What happens
 * next" steps and the tiers people choose from. Laid out like Settings: one centred column, a line between sections and none between rows,
 * hints on hover instead of under fields. Like the Community survey's questions, nothing is saved until
 * Publish, and leaving the page drops unpublished changes. Ctrl+Z and Ctrl+Y (or Ctrl+Shift+Z) undo and redo.
 * Nothing on the page moves: rows stay in the order they were added, which is the order the join page shows.
 * One version for everyone: no channels. Tier changes are part of the draft too: Publish applies them with the
 * content in one go (publish_join_page), with Payments' rules: a removed tier is archived and the people on it
 * keep it; a new name or amount applies to new members only.
 */

/** The PM's words (27 Nov), as given. To confirm: "and memberships" may have meant "and what happens next". */
const ABOUT = "When a member joins, edit the membership benefits and memberships when they try to join.";

/* ---------- Layout (Settings' column, sections and rows: src/app/admin/settings/parts.tsx) ---------- */

/*
 * One gap between neighbouring boxes, across a row and between rows. Every field, divider, Add button and Publish
 * ends on the content's right edge; a row's Remove sits past it, in a gutter the column keeps (one gap, then the
 * 32px button), so it never shortens a field.
 */
const Column = styled.div`
  --gap: var(--space-2);
  --remove-gutter: calc(var(--gap) + var(--space-6));
  width: 100%;
  max-width: 760px;
  margin-inline: auto;
  container: join-page / inline-size;
  padding-bottom: var(--space-8);
  padding-right: var(--remove-gutter);
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
`;

/* The title, with the info button beside it. */
/* A small gap, so the info button's hover square doesn't touch the title; its icon sits 12px from the text. */
const TitleText = styled.span`
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
`;

/* The info button: square, the 16px icon centred in 32px. */
const InfoButton = styled(Button)`
  width: var(--space-6);
  padding: 0;
`;

const Sections = styled.div`
  display: flex;
  flex-direction: column;
`;

/* One line between sections, none between rows: the lines show what belongs together. */
const Section = styled.section`
  display: flex;
  flex-direction: column;
  gap: var(--gap);
  padding-block: var(--space-6);

  &:first-child {
    padding-top: 0;
  }
  & + & {
    border-top: 1px solid var(--color-border);
  }
`;

/*
 * Every row is the same grid, so everything lines up by construction:
 * - lead: a label, or an item's icon and name, from the left edge (280px, as in Settings);
 * - field: from the field column to the field edge;
 * - slot: a trailing icon button (Remove), its glyph ending on the right edge. Empty on label rows, so every
 *   field ends on the same line.
 * Narrow: lead and slot share the first line, and the field goes under them. A label row's field takes the full
 * width; an item's (benefit, step, tier) ends where its name ends, beside the Remove column, so both of its
 * fields share one left edge (the name column) and one right edge.
 */
const Row = styled.div`
  display: grid;
  grid-template-columns: 280px minmax(0, 1fr) var(--space-6);
  grid-template-areas: "lead field slot";
  align-items: start;
  column-gap: var(--gap);
  margin-right: calc(var(--remove-gutter) * -1);

  @container join-page (max-width: 599px) {
    grid-template-columns: minmax(0, 1fr) var(--space-6);
    grid-template-areas:
      "lead slot"
      "field .";
    row-gap: var(--gap);

    /* An item's description goes under its name, on the name column, not under the icon. */
    &[data-item] > :nth-child(2) {
      margin-left: calc(var(--control-height) + var(--gap));
    }
  }
`;

const Lead = styled.div`
  grid-area: lead;
  min-width: 0;
`;

/* An item's lead: its icon, then its name on the name column (the icon's width plus --space-3). */
const ItemLead = styled(Lead)`
  display: grid;
  grid-template-columns: var(--control-height) minmax(0, 1fr);
  column-gap: var(--gap);
  align-items: start;
`;

const Texts = styled.div`
  display: flex;
  flex-direction: column;
  min-width: 0;
`;

/* The row's label is the visible one; the Field's own label row is kept for screen readers only. */
const Cell = styled.div`
  grid-area: field;
  min-width: 0;

  & > div > div:first-child {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
`;

/* The trailing column: the button sits a --space-2 past the edge, so its 16px glyph, not its box, ends on it. */
const Slot = styled.div`
  grid-area: slot;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  height: var(--control-height);
`;

/* Remove shows on the row under the pointer or the keyboard; always on touch screens. */
const RemoveSlot = styled(Slot)`
  opacity: 0;
  transition: opacity var(--duration) var(--ease);

  li:hover &,
  li:focus-within & {
    opacity: 1;
  }
  @media (hover: none) {
    opacity: 1;
  }
`;

/* Add and Remove: square, and pulled out by --space-2 so the glyph ends on the right edge like the fields' slot. */
const IconButton = styled(Button)`
  flex: none;
  width: var(--space-6);
  padding: 0;
  margin-right: calc(var(--space-2) * -1);
`;

/* A worded button: a lone + didn't say what it adds. Its box ends on the right edge, like Publish. */
/*
 * Add: a text action, not a ghost button (PM, 28 Nov). No padding and no hover fill, so its text ends exactly on
 * the right edge like every field; hovering underlines the words. The kit Button underneath keeps the focus ring.
 */
const AddButton = styled(Button)`
  flex: none;
  height: auto;
  padding: 0;

  &&:hover:not(:disabled):not([aria-disabled="true"]) {
    background: transparent;
    text-decoration: underline;
    text-underline-offset: var(--space-1);
  }
`;

/* The section's name on the left, Add on the right edge, both centred on one line. */
const SectionHead = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  min-height: var(--control-height);

  & > h2 {
    margin: 0;
    font-size: var(--text-md);
    font-weight: var(--weight-medium);
    line-height: var(--leading-heading);
    color: var(--color-text);
  }
`;

/* Its first line sits level with the first line of text in the field, as in Settings. Text only, as in
   Settings: the Field inside the row keeps the real (visually hidden) label. */
const RowLabel = styled.span`
  display: block;
  padding-block: calc((var(--control-height) - 1lh) / 2);
  font-size: var(--text-sm);
  font-weight: var(--weight-regular);
  line-height: var(--leading-ui);
  color: var(--color-text);

  /* Beside a textarea: level with its first line (inside its 1px border and --space-3 padding, at its 1.5 line height). */
  &[data-multiline] {
    padding-block: calc(1px + var(--space-3) + (1.5em - 1lh) / 2) 0;
  }

  /* Stacked, the label sits right above its field, one gap away: nothing beside it to be level with. */
  @container join-page (max-width: 599px) {
    &,
    &[data-multiline] {
      padding-block: 0;
    }
  }
`;

/* Rows stay in the order they were added; there's no reordering on this page (PM, 28 Nov). */
const Items = styled.ul`
  display: flex;
  flex-direction: column;
  gap: var(--gap);
  margin: 0;
  padding: 0;
  list-style: none;
`;

/* A tier's name fills the lead from the left edge (tiers have no icon); its Field's own label is for screen readers. */
/*
 * A tier has no icon, so its name fills the lead from the content's left edge (like the Heading and Subheading
 * labels); its amount is in the field column, ending where descriptions end. Stacked, both start on the left edge.
 */
const TierName = styled.div`
  grid-area: lead;
  min-width: 0;

  & > div > div:first-child {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
`;

const TierAmount = styled(TierName)`
  grid-area: field;
  margin-left: 0;
`;

const RowError = styled.p`
  display: flex;
  align-items: center;
  gap: var(--space-1);
  margin: 0;
  font-size: var(--text-xs);
  line-height: var(--leading-ui);
  color: var(--color-danger);
`;

/* Both labels share one cell, so the button keeps the wider one's width when it switches. */
const Labels = styled.span`
  display: inline-grid;

  & > span {
    grid-area: 1 / 1;
  }
  & > span[aria-hidden="true"] {
    visibility: hidden;
  }
`;

const Alert = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--text-sm);
  line-height: var(--leading-ui);
  color: var(--color-danger);

  & > svg {
    flex-shrink: 0;
  }
`;

const WrapTitle = styled(AlertDialogTitle)`
  overflow-wrap: anywhere;
`;

const WrapDescription = styled(AlertDialogDescription)`
  overflow-wrap: anywhere;
`;

const VisuallyHidden = styled.span`
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
`;

/* ---------- Loading and failure (the State lab's and, later, the real loader's) ---------- */

/* Placeholder shapes on the same row grid as the form, so nothing moves when it loads. */
const Bar = styled.span<{ $width?: string }>`
  display: block;
  height: var(--control-height);
  width: ${({ $width }) => $width ?? "100%"};
  max-width: 100%;
  border-radius: var(--radius-md);
  background: var(--color-surface);

  /* A line of text: as tall as the text, level with where it will sit. */
  &[data-text] {
    height: var(--space-3);
    margin-block: calc((var(--control-height) - var(--space-3)) / 2);
    border-radius: var(--radius-sm);
  }
`;

const Muted = styled.p`
  margin: 0;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
`;

/** Placeholder item rows (benefits, steps, tiers): an icon box and a name, then a description, in the real row grid. */
function LoadingItems({ count, icon = true }: { count: number; icon?: boolean }) {
  return (
    <Items>
      {Array.from({ length: count }, (_, i) => (
        <li key={i}>
          <Row data-item="">
            {icon ? (
              <ItemLead>
                <Bar $width="var(--control-height)" />
                <Bar />
              </ItemLead>
            ) : (
              <Lead>
                <Bar />
              </Lead>
            )}
            <Cell>
              <Bar />
            </Cell>
          </Row>
        </li>
      ))}
    </Items>
  );
}

/* The photo box (CommunityPhotoControls' drop zone) and the subheading's three-row textarea, at their real heights. */
const PHOTO_BOX = "calc(var(--space-8) * 2 + var(--space-4) + var(--space-1) / 2)";
const TEXTAREA_3 = "calc(var(--space-8) * 1.5)";

/** First load: the title for real, then every section (welcome, photo, benefits, steps, tiers) in its real rows. */
export function JoinPageEditorLoading({ takingLonger = false }: { takingLonger?: boolean }) {
  const status = takingLonger ? "Still loading. This is taking longer than usual." : "Loading the join page";
  return (
    <Column aria-busy="true">
      <ListPageHeader
        title={
          <TitleText>
            Join page
            <Bar aria-hidden="true" data-text="" $width="var(--space-6)" style={{ visibility: "hidden", height: "var(--space-6)", margin: 0 }} />
          </TitleText>
        }
      />
      <Sections aria-hidden="true">
        <Section>
          <Row>
            <Lead>
              <Bar data-text="" $width="30%" />
            </Lead>
            <Cell>
              <Bar />
            </Cell>
          </Row>
          <Row>
            <Lead>
              <Bar data-text="" $width="40%" />
            </Lead>
            <Cell>
              <Bar style={{ height: TEXTAREA_3 }} />
            </Cell>
          </Row>
        </Section>
        <Section>
          <SectionHead>
            <h2>{PHOTO.title}</h2>
          </SectionHead>
          <Bar style={{ height: PHOTO_BOX }} />
        </Section>
        <Section>
          <SectionHead>
            <h2>{LISTS.benefits.title}</h2>
          </SectionHead>
          <LoadingItems count={4} />
        </Section>
        <Section>
          <SectionHead>
            <h2>{LISTS.steps.title}</h2>
          </SectionHead>
          <LoadingItems count={3} />
        </Section>
        <Section>
          <SectionHead>
            <h2>{TIERS.title}</h2>
          </SectionHead>
          <LoadingItems count={3} icon={false} />
        </Section>
      </Sections>
      {takingLonger && <Muted aria-hidden="true">Still loading. This is taking longer than usual.</Muted>}
      <VisuallyHidden role="status">{status}</VisuallyHidden>
    </Column>
  );
}

/** The content couldn't load. */
export function JoinPageEditorFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <Column>
      <ListPageHeader title="Join page" />
      <div role="alert">
        <EmptyState
          icon={CircleAlert}
          title="Couldn't load the join page"
          action={
            <Button type="button" $variant="outline" $size="sm" onClick={onRetry}>
              <Icon icon={RotateCw} size={16} />
              Try again
            </Button>
          }
        />
      </div>
    </Column>
  );
}

/* ---------- Hints: on hover, not under the field ---------- */

/** Text with a hint on hover. Screen readers get the hint through `hintId` on the field it describes. */
function Hinted({ hint, hintId, children }: { hint: string; hintId: string; children: React.ReactElement }) {
  return (
    <>
      <Tooltip content={hint} pinOnClick={false} delayDuration={300}>
        {children}
      </Tooltip>
      <VisuallyHidden id={hintId}>{hint}</VisuallyHidden>
    </>
  );
}

/* ---------- The editor ---------- */

const TIERS = {
  title: "Tiers",
  hint: "Yearly amounts in dollars. A new cost applies to new members only. People on a removed tier keep it",
  add: "Add tier",
};

const PUBLISH_ID = "join-page-publish";
const RETRY_ID = "join-page-retry";
const fieldId = (key: FieldKey) => `join-page-${key.replace(/\./g, "-")}`;

type ListKey = "benefits" | "steps";

const LISTS = {
  benefits: {
    title: "Membership benefits",
    hint: "3 to 5 benefits",
    noun: "benefit",
    add: "Add benefit",
    min: LIMITS.minBenefits,
    max: LIMITS.maxBenefits,
    description: LIMITS.benefitDescription,
    icon: "Star",
  },
  steps: {
    title: "What happens next",
    hint: "Up to 3 steps, on the page they see after paying. With none, this part is left out",
    noun: "step",
    add: "Add step",
    min: 0,
    max: LIMITS.maxSteps,
    description: LIMITS.stepDescription,
    icon: "CircleCheck",
  },
} as const;

/** Typing in one field within this long is one undo step. */
const TYPING_MERGE_MS = 1000;
const HISTORY_LIMIT = 100;
/** Read in event handlers only (edits), never while rendering. */
const clock = () => Date.now();

/** A write that throws counts as a failed one. */
async function attempt(run: () => Promise<ActionResult>): Promise<ActionResult> {
  try {
    return await run();
  } catch {
    return { status: "error", message: "" };
  }
}

/** What publishing does to the tiers it removes, or null when it removes none. */
function removalCopy(removed: TierDraft[], counts: Record<string, number> | null | undefined) {
  if (removed.length === 0) return null;
  const one = removed.length === 1;
  const these = one ? "this tier" : "these tiers";
  const known = removed.every((t) => t.id && counts && typeof counts[t.id] === "number");
  const total = known ? removed.reduce((sum, t) => sum + (counts?.[t.id ?? ""] ?? 0), 0) : null;
  const keep = "They keep it and keep paying its price, but nobody new can choose it.";
  const who =
    total === null
      ? keep
      : total === 0
        ? `Nobody is on ${these}.`
        : `${total} ${total === 1 ? "member is" : "members are"} on ${these}. ${keep}`;
  return {
    title: one ? `Remove ${removed[0].name}?` : `Remove ${removed.length} tiers?`,
    names: one ? null : removed.map((t) => t.name).join(", "),
    body: `${who} This can't be undone.`,
  };
}

/** A row's Remove: the trash icon with a "Remove" tooltip. */
function RemoveButton({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <Tooltip content="Remove" pinOnClick={false}>
      <IconButton type="button" $variant="ghost" $size="sm" aria-label={`Remove ${label}`} onClick={onRemove}>
        <Icon icon={Trash2} />
      </IconButton>
    </Tooltip>
  );
}

export interface JoinPageEditorProps {
  /** What's live now: the published content, or today's copy before the first publish. */
  published: JoinPageContent;
  /** The tiers offered now, in order. */
  tiers: OfferedTier[];
  /** Current members on each offered tier, by id; null when they couldn't be counted. */
  memberCounts?: Record<string, number> | null;
  publish: (content: JoinPageContent, tiers: TierDraft[]) => Promise<ActionResult>;
  /** Called after a publish works, e.g. to load the new content into the page. */
  onPublished?: () => void;
  /**
   * The community photo section (the referral page's banner). Demo data only until it has storage
   * (docs/launch/backend-needed.md, section 8, "Community photo"): without it the section isn't shown.
   */
  photo?: { published: CommunityPhoto | null; save: (photo: CommunityPhoto | null) => Promise<{ ok: boolean }> };
}

const PHOTO = {
  title: "Community photo",
  hint: "The photo at the top of the referral page",
};

export function JoinPageEditor({
  published: initialContent,
  tiers: initialTiers,
  memberCounts,
  publish,
  onPublished,
  photo: photoSection,
}: JoinPageEditorProps) {
  const { toast } = useToast();
  const [published, setPublished] = React.useState<JoinPageDraft>(() => ({
    content: initialContent,
    tiers: tierDrafts(initialTiers),
    photo: photoSection?.published ?? null,
  }));
  // A photo uploading or its last upload error: outside the draft and its undo history.
  const [upload, setUpload] = React.useState<PhotoUpload>({ uploading: false });
  const [draft, setDraft] = React.useState<JoinPageDraft>(() => structuredClone(published));
  const [tried, setTried] = React.useState(false);
  const [publishing, setPublishing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [stale, setStale] = React.useState(false);
  const { content, tiers } = draft;

  const photoChanged = !!photoSection && !samePhoto(draft.photo ?? null, published.photo ?? null);
  const changed = !sameContent(content, published.content) || !sameTiers(tiers, published.tiers) || photoChanged;

  const issues = React.useMemo(() => (tried ? [...validate(content), ...validateTiers(tiers)] : []), [tried, content, tiers]);
  const issueFor = (key: FieldKey) => issues.find((i) => i.field === key)?.message;

  /* Focus moves after a render (a row added or removed, Publish going away). */
  const focusNext = React.useRef<string | null>(null);
  const setFocusTarget = (id: string) => {
    focusNext.current = id;
  };
  React.useEffect(() => {
    if (!focusNext.current) return;
    document.getElementById(focusNext.current)?.focus();
    focusNext.current = null;
  });

  /* ---------- Undo and redo ---------- */

  const history = React.useRef<{ past: JoinPageDraft[]; future: JoinPageDraft[]; key: string | null; at: number }>({
    past: [],
    future: [],
    key: null,
    at: 0,
  });

  /** Every edit goes through here. `key` names the field being typed in, so a burst of typing is one step. */
  function update(next: JoinPageDraft, key: string | null = null) {
    const h = history.current;
    const now = clock();
    if (!(key && h.key === key && now - h.at < TYPING_MERGE_MS)) {
      h.past.push(draft);
      if (h.past.length > HISTORY_LIMIT) h.past.shift();
    }
    h.future = [];
    h.key = key;
    h.at = now;
    setDraft(next);
  }
  const updateContent = (next: JoinPageContent, key: string | null = null) => update({ ...draft, content: next }, key);
  const updateTiers = (next: TierDraft[], key: string | null = null) => update({ ...draft, tiers: next }, key);
  const updatePhoto = (next: CommunityPhoto | null, key: string | null = null) => update({ ...draft, photo: next }, key);

  function step(direction: "undo" | "redo") {
    const h = history.current;
    const from = direction === "undo" ? h.past : h.future;
    const to = direction === "undo" ? h.future : h.past;
    const target = from.pop();
    if (!target) return;
    to.push(draft);
    h.key = null;
    setDraft(target);
  }

  // Read at key time, so the listener always acts on the latest draft.
  const stepRef = React.useRef(step);
  React.useEffect(() => {
    stepRef.current = step;
  });
  React.useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.defaultPrevented) return;
      const key = event.key.toLowerCase();
      const redo = key === "y" || (key === "z" && event.shiftKey);
      if (key !== "z" && !redo) return;
      // Not while something else is open on top (the icon picker, a dialog).
      if ((event.target as Element | null)?.closest?.("[role=dialog], [role=alertdialog]")) return;
      event.preventDefault();
      stepRef.current(redo ? "redo" : "undo");
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  /* ---------- Editing ---------- */

  const set = (key: "heading" | "subheading", value: string) => updateContent({ ...content, [key]: value }, key);

  function editItem(list: ListKey, id: string, patch: Partial<JoinPageItem>, key: string | null = null) {
    updateContent({ ...content, [list]: content[list].map((i) => (i.id === id ? { ...i, ...patch } : i)) }, key);
  }

  function addItem(list: ListKey) {
    const item: JoinPageItem = { id: crypto.randomUUID(), icon: LISTS[list].icon, name: "", description: "" };
    updateContent({ ...content, [list]: [...content[list], item] });
    setFocusTarget(fieldId(`${list}.${item.id}.name`));
  }

  function removeItem(list: ListKey, id: string) {
    const items = content[list];
    const index = items.findIndex((i) => i.id === id);
    const rest = items.filter((i) => i.id !== id);
    updateContent({ ...content, [list]: rest });
    // The cursor goes to the row that takes its place, the one before it, or Add.
    const next = rest[index] ?? rest[index - 1];
    setFocusTarget(next ? fieldId(`${list}.${next.id}.name`) : `join-page-add-${list}`);
  }

  function editTier(key: string, patch: Partial<TierDraft>, field: string) {
    updateTiers(
      tiers.map((t) => (t.key === key ? { ...t, ...patch } : t)),
      field,
    );
  }

  function addTier() {
    const tier: TierDraft = { key: crypto.randomUUID(), id: null, name: "", price: "" };
    updateTiers([...tiers, tier]);
    setFocusTarget(fieldId(`tiers.${tier.key}.name`));
  }

  function removeTier(key: string) {
    const index = tiers.findIndex((t) => t.key === key);
    const rest = tiers.filter((t) => t.key !== key);
    updateTiers(rest);
    const next = rest[index] ?? rest[index - 1];
    setFocusTarget(next ? fieldId(`tiers.${next.key}.name`) : "join-page-add-tiers");
  }

  /* ---------- Publishing ---------- */

  const publishingRef = React.useRef(false);
  const [confirming, setConfirming] = React.useState<ReturnType<typeof removalCopy>>(null);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const confirmed = React.useRef(false);

  function requestPublish() {
    if (publishingRef.current || upload.uploading) return;
    const removed = published.tiers.filter((t) => t.id && !tiers.some((d) => d.id === t.id));
    const copy = removalCopy(removed, memberCounts);
    if (!copy) {
      void publishNow();
      return;
    }
    confirmed.current = false;
    setConfirming(copy);
    setConfirmOpen(true);
  }

  async function publishNow() {
    // Publish waits for a photo that's still uploading (the button is hidden meanwhile).
    if (publishingRef.current || upload.uploading) return;
    if (document.activeElement?.id === RETRY_ID) document.getElementById(PUBLISH_ID)?.focus();
    setTried(true);
    setError(null);
    setStale(false);
    const found = [...validate(content), ...validateTiers(tiers)];
    if (found.length > 0) {
      document.getElementById(fieldId(found[0].field))?.focus();
      return;
    }
    publishingRef.current = true;
    setPublishing(true);
    // Amounts as stored: "$30.00" is published as 30, and shows as 30 afterwards.
    const snapshot: JoinPageDraft = {
      content: toPublish(content),
      tiers: tiers.map((t) => ({ ...t, name: t.name.trim(), price: String(tierPrice(t.price) ?? t.price.trim()) })),
      photo: draft.photo ? { ...draft.photo, alt: draft.photo.alt.trim() } : (draft.photo ?? null),
    };
    // The photo first (its own store), then the content and tiers.
    if (photoSection && photoChanged) {
      const saved = await photoSection.save(snapshot.photo ?? null).catch(() => ({ ok: false }));
      if (!saved.ok) {
        publishingRef.current = false;
        setPublishing(false);
        setError("Couldn't publish. Your changes are still here");
        return;
      }
    }
    const result = await attempt(() => publish(snapshot.content, snapshot.tiers));
    publishingRef.current = false;
    setPublishing(false);
    if (result.status === "error") {
      setError(result.message || "Couldn't publish. Your changes are still here");
      setStale(!!result.data?.stale);
      return;
    }
    setPublished(snapshot);
    setDraft(structuredClone(snapshot));
    setTried(false);
    // Publish goes away with nothing left to publish: the cursor moves to the page's heading.
    setFocusTarget("join-page-heading");
    toast({ title: "Published the join page", description: "People who join from now see it" });
    // New tiers get their ids on the server; the page loads them again.
    onPublished?.();
  }

  return (
    <Column>
      <ListPageHeader
        title={
          <TitleText>
            Join page
            <Tooltip content={ABOUT}>
              <InfoButton type="button" $variant="ghost" $size="sm" aria-label={`About the join page. ${ABOUT}`}>
                <Icon icon={Info} />
              </InfoButton>
            </Tooltip>
          </TitleText>
        }
        actions={
          changed &&
          !upload.uploading && (
            <Button
              id={PUBLISH_ID}
              type="button"
              onClick={requestPublish}
              aria-busy={publishing || undefined}
              aria-disabled={publishing || undefined}
            >
              <Labels>
                <span aria-hidden={publishing || undefined}>Publish</span>
                <span aria-hidden={!publishing || undefined}>Publishing…</span>
              </Labels>
            </Button>
          )
        }
      />

      {error && (
        <Alert role="alert">
          <Icon icon={CircleAlert} size={14} />
          {error}
          {/* Publishing this copy again would be refused again. */}
          {stale ? (
            <Button type="button" $variant="outline" $size="sm" onClick={() => window.location.reload()}>
              <Icon icon={RotateCw} size={16} />
              Reload
            </Button>
          ) : (
            <Button id={RETRY_ID} type="button" $variant="outline" $size="sm" onClick={requestPublish}>
              <Icon icon={RotateCw} size={16} />
              Try again
            </Button>
          )}
        </Alert>
      )}

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        {confirming && (
          <AlertDialogContent
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              (event.currentTarget as HTMLElement).focus();
            }}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              document.getElementById(PUBLISH_ID)?.focus();
              if (confirmed.current) {
                confirmed.current = false;
                void publishNow();
              }
            }}
          >
            <WrapTitle>{confirming.title}</WrapTitle>
            <WrapDescription>
              {confirming.names && (
                <>
                  {confirming.names}
                  <br />
                </>
              )}
              {confirming.body}
            </WrapDescription>
            <AlertDialogActions>
              <AlertDialogCancel asChild>
                <CancelButton />
              </AlertDialogCancel>
              <AlertDialogAction asChild>
                <Button type="button" $variant="danger" onClick={() => (confirmed.current = true)}>
                  Publish
                </Button>
              </AlertDialogAction>
            </AlertDialogActions>
          </AlertDialogContent>
        )}
      </AlertDialog>

      {/* While publishing, the form holds still: what's being published is what's on screen. */}
      <Sections inert={publishing} aria-busy={publishing || undefined}>
        <Section aria-label="Welcome">
          <Row>
            <Lead>
              <RowLabel>Heading</RowLabel>
            </Lead>
            <Cell>
              <Field label="Heading" id={fieldId("heading")} error={issueFor("heading")}>
                {(p) => <CountedInput {...p} maxLength={LIMITS.heading} value={content.heading} onChange={(e) => set("heading", e.target.value)} />}
              </Field>
            </Cell>
          </Row>
          <Row>
            <Lead>
              <RowLabel data-multiline="">Subheading</RowLabel>
            </Lead>
            <Cell>
              <Field label="Subheading" id={fieldId("subheading")} error={issueFor("subheading")}>
                {(p) => (
                  <Textarea
                    {...p}
                    rows={3}
                    maxLength={LIMITS.subheading}
                    value={content.subheading}
                    onChange={(e) => set("subheading", e.target.value)}
                  />
                )}
              </Field>
            </Cell>
          </Row>
        </Section>

        {/* Right after the heading and subheading: it's the banner photo, the first thing on the page. */}
        {photoSection && (
          <Section aria-labelledby="join-page-photo-title" aria-describedby="join-page-photo-hint">
            <SectionHead>
              <Hinted hint={PHOTO.hint} hintId="join-page-photo-hint">
                <h2 id="join-page-photo-title">{PHOTO.title}</h2>
              </Hinted>
            </SectionHead>
            <CommunityPhotoControls
              photo={draft.photo ?? null}
              upload={upload}
              onUpload={setUpload}
              onPhoto={(next) => updatePhoto(next)}
              onAlt={(alt) => draft.photo && updatePhoto({ ...draft.photo, alt }, "photo-alt")}
            />
          </Section>
        )}

        {(["benefits", "steps"] as const).map((list) => {
          const spec = LISTS[list];
          const items = content[list];
          const titleId = `join-page-${list}-title`;
          const hintId = `join-page-${list}-hint`;
          return (
            <Section key={list} aria-labelledby={titleId} aria-describedby={hintId}>
              <SectionHead>
                <Hinted hint={spec.hint} hintId={hintId}>
                  <h2 id={titleId}>{spec.title}</h2>
                </Hinted>
                {/* At the most allowed, Add goes away; at the fewest, Remove does. */}
                {items.length < spec.max && (
                  <AddButton id={`join-page-add-${list}`} type="button" $variant="ghost" $size="sm" onClick={() => addItem(list)}>
                    <Icon icon={Plus} />
                    {spec.add}
                  </AddButton>
                )}
              </SectionHead>
              {items.length > 0 && (
                <Items aria-labelledby={titleId}>
                  {items.map((item, index) => {
                      const label = `${spec.noun} ${index + 1}`;
                      const nameKey = `${list}.${item.id}.name` as const;
                      const descriptionKey = `${list}.${item.id}.description` as const;
                      const nameError = issueFor(nameKey);
                      const nameErrorId = `${fieldId(nameKey)}-error`;
                      return (
                        <li key={item.id}>
                        <Row data-item="">
                          <ItemLead>
                            <IconPicker value={item.icon} onChange={(icon) => editItem(list, item.id, { icon })} label={`Icon for ${label}`} />
                            <Texts>
                              <CountedInput
                                id={fieldId(nameKey)}
                                aria-label={`Name of ${label}`}
                                placeholder="Name"
                                aria-invalid={nameError ? true : undefined}
                                aria-describedby={nameError ? nameErrorId : undefined}
                                maxLength={LIMITS.name}
                                value={item.name}
                                onChange={(e) => editItem(list, item.id, { name: e.target.value }, nameKey)}
                              />
                              {nameError && (
                                <RowError id={nameErrorId}>
                                  <Icon icon={CircleAlert} size={14} />
                                  {nameError}
                                </RowError>
                              )}
                            </Texts>
                          </ItemLead>
                          <Cell>
                            <Field label={`Description of ${label}`} id={fieldId(descriptionKey)} error={issueFor(descriptionKey)}>
                              {(p) => (
                                <CountedInput
                                  {...p}
                                  placeholder="Description"
                                  maxLength={spec.description}
                                  value={item.description}
                                  onChange={(e) => editItem(list, item.id, { description: e.target.value }, descriptionKey)}
                                />
                              )}
                            </Field>
                          </Cell>
                          <RemoveSlot>{items.length > spec.min && <RemoveButton label={label} onRemove={() => removeItem(list, item.id)} />}</RemoveSlot>
                        </Row>
                        </li>
                      );
                    })}
                </Items>
              )}
            </Section>
          );
        })}

        <Section aria-labelledby="join-page-tiers-title" aria-describedby="join-page-tiers-hint">
          <SectionHead>
            <Hinted hint={TIERS.hint} hintId="join-page-tiers-hint">
              <h2 id="join-page-tiers-title">{TIERS.title}</h2>
            </Hinted>
            {tiers.length < LIMITS.maxTiers && (
              <AddButton id="join-page-add-tiers" type="button" $variant="ghost" $size="sm" onClick={addTier}>
                <Icon icon={Plus} />
                {TIERS.add}
              </AddButton>
            )}
          </SectionHead>
          {tiers.length > 0 && (
            <Items aria-labelledby="join-page-tiers-title">
              {tiers.map((tier, index) => {
                  const label = `tier ${index + 1}`;
                  const nameKey = `tiers.${tier.key}.name` as const;
                  const priceKey = `tiers.${tier.key}.price` as const;
                  return (
                    <li key={tier.key}>
                    <Row data-tier="">
                      <TierName>
                        <Field label={`Name of ${label}`} id={fieldId(nameKey)} error={issueFor(nameKey)}>
                          {(p) => (
                            <CountedInput
                              {...p}
                              placeholder="Name"
                              maxLength={LIMITS.tierName}
                              value={tier.name}
                              onChange={(e) => editTier(tier.key, { name: e.target.value }, nameKey)}
                            />
                          )}
                        </Field>
                      </TierName>
                      <TierAmount>
                        <Field label={`Yearly amount of ${label}`} id={fieldId(priceKey)} error={issueFor(priceKey)}>
                          {(p) => (
                            <Input
                              {...p}
                              inputMode="decimal"
                              placeholder="Amount"
                              value={tier.price}
                              onChange={(e) => editTier(tier.key, { price: e.target.value }, priceKey)}
                            />
                          )}
                        </Field>
                      </TierAmount>
                      <RemoveSlot>{tiers.length > LIMITS.minTiers && <RemoveButton label={label} onRemove={() => removeTier(tier.key)} />}</RemoveSlot>
                    </Row>
                    </li>
                  );
                })}
            </Items>
          )}
        </Section>
      </Sections>
    </Column>
  );
}
