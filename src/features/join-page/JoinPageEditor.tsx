"use client";

import * as React from "react";
import { styled } from "next-yak";
import { CircleAlert, Info, Plus, RotateCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/components/ui/Toast";
import { Tooltip } from "@/components/ui/Tooltip";
import { SidebarOpenButton } from "@/components/patterns/Sidebar";
import { CountedInput } from "./CountedInput";
import { IconPicker } from "./IconPicker";
import { LIMITS, sameContent, toPublish, validate, type ActionResult, type FieldKey, type JoinPageContent, type JoinPageItem } from "./model";

/*
 * The Join page section (/admin/join-page): the join page's heading, subheading, benefits and "What happens
 * next" steps. Like the Community survey's questions, nothing is saved until Publish, and leaving the page
 * drops unpublished changes. One version for everyone: no tiers, no channels.
 */

/** The PM's words (27 Nov), as given. To confirm: "and memberships" may have meant "and what happens next". */
const ABOUT = "When a member joins, edit the membership benefits and memberships when they try to join.";

const Wrap = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
  width: 100%;
  max-width: var(--flow-width);
`;

/* Title and info on the left, Publish on the right. Sticks while the form scrolls, like the survey's bar. */
const Bar = styled.div`
  position: sticky;
  top: 0;
  z-index: var(--z-sticky);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2) var(--space-4);
  min-height: var(--control-height);
  padding: var(--space-2) 0;
  background: var(--color-bg);
  border-bottom: 1px solid var(--color-border);
`;

const TitleGroup = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1) var(--space-3);
  min-width: 0;
`;

/* The page's h1, styled like ListPageHeader's, with the sidebar's open button before it as ListPageHeader does. */
const Title = styled.h1`
  margin: 0;
  font-size: var(--text-lg);
  font-weight: var(--weight-medium);
  line-height: var(--leading-heading);
  letter-spacing: var(--tracking-tight);
  color: var(--color-text);

  /* Focused by script only (after a publish, or arriving from the mobile navigation). */
  &:focus {
    outline: none;
  }
`;

const Quiet = styled.span`
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  font-size: var(--text-xs);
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

const Locked = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-6);
`;

const Section = styled.section`
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
`;

/* The section's name, and the one way to add to it on the right. */
const SectionHead = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  min-height: var(--space-6);

  & > h2 {
    margin: 0;
    font-size: var(--text-md);
    font-weight: var(--weight-medium);
    line-height: var(--leading-heading);
    color: var(--color-text);
  }
`;

/* One row per item, the way the join page shows it: the icon, then the name over the description. */
const Rows = styled.ul`
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
  border-top: 1px solid var(--color-border);

  & > li {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: start;
    gap: var(--space-3);
    padding: var(--space-3) 0;
    border-bottom: 1px solid var(--color-border);
  }
`;

/* Name and description read as one item, so they sit close. */
const Texts = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0;
  min-width: 0;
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

/* ---------- Loading and failure (the State lab's and, later, the real loader's) ---------- */

const Bars = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
`;

const BarLine = styled.span<{ $width: string }>`
  display: block;
  height: var(--control-height);
  width: ${({ $width }) => $width};
  max-width: 100%;
  border-radius: var(--radius-md);
  background: var(--color-surface);
`;

const VisuallyHidden = styled.span`
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
`;

const Muted = styled.p`
  margin: 0;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
`;

/** First load: the title row for real, placeholder fields where the form will be. */
export function JoinPageEditorLoading({ takingLonger = false }: { takingLonger?: boolean }) {
  const status = takingLonger ? "Still loading. This is taking longer than usual." : "Loading the join page";
  return (
    <Wrap aria-busy="true">
      <Bar>
        <TitleGroup>
          <SidebarOpenButton slot />
          <Title>Join page</Title>
        </TitleGroup>
      </Bar>
      <Bars aria-hidden="true">
        <BarLine $width="60%" />
        <BarLine $width="100%" />
        <BarLine $width="100%" />
        <BarLine $width="100%" />
        <BarLine $width="100%" />
      </Bars>
      {takingLonger && <Muted aria-hidden="true">Still loading. This is taking longer than usual.</Muted>}
      <VisuallyHidden role="status">{status}</VisuallyHidden>
    </Wrap>
  );
}

/** The content couldn't load. Only this tab says so; the links tab still works. */
export function JoinPageEditorFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <Wrap>
      <Bar>
        <TitleGroup>
          <SidebarOpenButton slot />
          <Title>Join page</Title>
        </TitleGroup>
      </Bar>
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
    </Wrap>
  );
}

/* ---------- The editor ---------- */

const PUBLISH_ID = "join-page-publish";
const RETRY_ID = "join-page-retry";
const TITLE_ID = "join-page-title";
const fieldId = (key: FieldKey) => `join-page-${key.replace(/\./g, "-")}`;

type ListKey = "benefits" | "steps";

const LISTS = {
  benefits: { title: "Membership benefits", noun: "benefit", add: "Add benefit", min: LIMITS.minBenefits, max: LIMITS.maxBenefits, description: LIMITS.benefitDescription, icon: "Star" },
  steps: { title: "What happens next", noun: "step", add: "Add step", min: 0, max: LIMITS.maxSteps, description: LIMITS.stepDescription, icon: "CircleCheck" },
} as const;

/** A write that throws counts as a failed one. */
async function attempt(run: () => Promise<ActionResult>): Promise<ActionResult> {
  try {
    return await run();
  } catch {
    return { status: "error", message: "" };
  }
}

export interface JoinPageEditorProps {
  /** What's live now: the published content, or today's copy before the first publish. */
  published: JoinPageContent;
  publish: (content: JoinPageContent) => Promise<ActionResult>;
  /** Called after a publish works, e.g. to load the new content into the page. */
  onPublished?: () => void;
}

export function JoinPageEditor({ published: initial, publish, onPublished }: JoinPageEditorProps) {
  const { toast } = useToast();
  const [published, setPublished] = React.useState(initial);
  const [content, setContent] = React.useState<JoinPageContent>(() => structuredClone(initial));
  const [tried, setTried] = React.useState(false);
  const [publishing, setPublishing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const changed = !sameContent(content, published);

  const issues = React.useMemo(() => (tried ? validate(content) : []), [tried, content]);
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

  /* ---------- Editing ---------- */

  const set = <K extends "heading" | "subheading">(key: K, value: string) => setContent((c) => ({ ...c, [key]: value }));

  function editItem(list: ListKey, id: string, patch: Partial<JoinPageItem>) {
    setContent((c) => ({ ...c, [list]: c[list].map((i) => (i.id === id ? { ...i, ...patch } : i)) }));
  }

  function addItem(list: ListKey) {
    const item: JoinPageItem = { id: crypto.randomUUID(), icon: LISTS[list].icon, name: "", description: "" };
    setContent((c) => ({ ...c, [list]: [...c[list], item] }));
    setFocusTarget(fieldId(`${list}.${item.id}.name`));
  }

  function removeItem(list: ListKey, id: string) {
    const items = content[list];
    const index = items.findIndex((i) => i.id === id);
    const rest = items.filter((i) => i.id !== id);
    setContent((c) => ({ ...c, [list]: rest }));
    // The cursor goes to the row that takes its place, the one before it, or Add.
    const next = rest[index] ?? rest[index - 1];
    setFocusTarget(next ? fieldId(`${list}.${next.id}.name`) : `join-page-add-${list}`);
  }

  /* ---------- Publishing ---------- */

  const publishingRef = React.useRef(false);

  async function requestPublish() {
    if (publishingRef.current) return;
    if (document.activeElement?.id === RETRY_ID) document.getElementById(PUBLISH_ID)?.focus();
    setTried(true);
    setError(null);
    const found = validate(content);
    if (found.length > 0) {
      document.getElementById(fieldId(found[0].field))?.focus();
      return;
    }
    publishingRef.current = true;
    setPublishing(true);
    const snapshot = toPublish(content);
    const result = await attempt(() => publish(snapshot));
    publishingRef.current = false;
    setPublishing(false);
    if (result.status === "error") {
      setError(result.message || "Couldn't publish. Your changes are still here");
      return;
    }
    setPublished(snapshot);
    setContent(structuredClone(snapshot));
    setTried(false);
    // Publish goes away with nothing left to publish: the cursor moves to the title.
    setFocusTarget(TITLE_ID);
    toast({ title: "Published the join page", description: "People who join from now see it" });
    onPublished?.();
  }

  const problems = issues.length;

  return (
    <Wrap>
      <Bar>
        <TitleGroup>
          <SidebarOpenButton slot />
          <Title id={TITLE_ID} tabIndex={-1}>
            Join page
          </Title>
          <Tooltip content={ABOUT}>
            <Button type="button" $variant="ghost" $size="sm" aria-label={`About the join page. ${ABOUT}`}>
              <Icon icon={Info} />
            </Button>
          </Tooltip>
          {problems > 0 && (
            <Quiet role="status">
              <Icon icon={CircleAlert} size={14} />
              {problems === 1 ? "Fix 1 field to publish" : `Fix ${problems} fields to publish`}
            </Quiet>
          )}
        </TitleGroup>
        {changed && (
          <Button
            id={PUBLISH_ID}
            type="button"
            onClick={() => void requestPublish()}
            aria-busy={publishing || undefined}
            aria-disabled={publishing || undefined}
          >
            <Labels>
              <span aria-hidden={publishing || undefined}>Publish</span>
              <span aria-hidden={!publishing || undefined}>Publishing…</span>
            </Labels>
          </Button>
        )}
      </Bar>

      {error && (
        <Alert role="alert">
          <Icon icon={CircleAlert} size={14} />
          {error}
          <Button id={RETRY_ID} type="button" $variant="outline" $size="sm" onClick={() => void requestPublish()}>
            <Icon icon={RotateCw} size={16} />
            Try again
          </Button>
        </Alert>
      )}

      {/* While publishing, the form holds still: what's being published is what's on screen. */}
      <Locked inert={publishing} aria-busy={publishing || undefined}>
        <Section aria-label="Welcome">
          <Field label="Heading" id={fieldId("heading")} error={issueFor("heading")}>
            {(p) => <CountedInput {...p} maxLength={LIMITS.heading} value={content.heading} onChange={(e) => set("heading", e.target.value)} />}
          </Field>
          <Field label="Subheading" id={fieldId("subheading")} error={issueFor("subheading")}>
            {(p) => <Textarea {...p} rows={3} maxLength={LIMITS.subheading} value={content.subheading} onChange={(e) => set("subheading", e.target.value)} />}
          </Field>
        </Section>

        {(["benefits", "steps"] as const).map((list) => {
          const spec = LISTS[list];
          const items = content[list];
          const titleId = `join-page-${list}-title`;
          return (
            <Section key={list} aria-labelledby={titleId}>
              <SectionHead>
                <h2 id={titleId}>{spec.title}</h2>
                {/* At the most allowed, Add goes away; at the fewest, Remove does. */}
                {items.length < spec.max && (
                  <Tooltip content={spec.add} pinOnClick={false}>
                    <Button id={`join-page-add-${list}`} type="button" $variant="ghost" $size="sm" aria-label={spec.add} onClick={() => addItem(list)}>
                      <Icon icon={Plus} />
                    </Button>
                  </Tooltip>
                )}
              </SectionHead>
              {items.length > 0 && (
                <Rows aria-labelledby={titleId}>
                  {items.map((item, index) => {
                    const label = `${spec.noun} ${index + 1}`;
                    const nameKey = `${list}.${item.id}.name` as const;
                    const descriptionKey = `${list}.${item.id}.description` as const;
                    const rowError = issueFor(nameKey) ?? issueFor(descriptionKey);
                    const errorId = `${fieldId(nameKey)}-error`;
                    return (
                      <li key={item.id}>
                        <IconPicker value={item.icon} onChange={(icon) => editItem(list, item.id, { icon })} label={`Icon for ${label}`} />
                        <Texts>
                          <CountedInput
                            id={fieldId(nameKey)}
                            appearance="quiet"
                            aria-label={`Name of ${label}`}
                            placeholder="Name"
                            aria-invalid={issueFor(nameKey) ? true : undefined}
                            aria-describedby={issueFor(nameKey) ? errorId : undefined}
                            maxLength={LIMITS.name}
                            value={item.name}
                            onChange={(e) => editItem(list, item.id, { name: e.target.value })}
                          />
                          <CountedInput
                            id={fieldId(descriptionKey)}
                            appearance="quiet"
                            aria-label={`Description of ${label}`}
                            placeholder="Description"
                            aria-invalid={issueFor(descriptionKey) ? true : undefined}
                            aria-describedby={issueFor(descriptionKey) ? errorId : undefined}
                            maxLength={spec.description}
                            value={item.description}
                            onChange={(e) => editItem(list, item.id, { description: e.target.value })}
                          />
                          {rowError && (
                            <RowError id={errorId}>
                              <Icon icon={CircleAlert} size={14} />
                              {rowError}
                            </RowError>
                          )}
                        </Texts>
                        {items.length > spec.min ? (
                          <Tooltip content="Remove" pinOnClick={false}>
                            <Button type="button" $variant="ghost" $size="sm" aria-label={`Remove ${label}`} onClick={() => removeItem(list, item.id)}>
                              <Icon icon={Trash2} />
                            </Button>
                          </Tooltip>
                        ) : (
                          <span />
                        )}
                      </li>
                    );
                  })}
                </Rows>
              )}
            </Section>
          );
        })}
      </Locked>
    </Wrap>
  );
}
