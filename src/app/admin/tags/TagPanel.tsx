"use client";

import * as React from "react";
import { styled } from "next-yak";
import { ArrowUpRight, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { DisabledReason } from "@/components/ui/DisabledReason";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/Input";
import { Sheet, SheetBody, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/Sheet";
import { TAG_ROLES, type TagEmailUse } from "@/features/tags/usage";
import type { TagColor, TagItem } from "./data";
import { ColourPicker, GroupLabel, Quiet, ROLE, RegionFailed, TextLink, emailHref, peopleHref } from "./parts";

/** People's tag manager says this for a name that's taken. */
export const NAME_TAKEN = "A tag with this name already exists. Choose another name.";
/** delete_tag refuses (in_use) while any automatic email outside the trash starts from the tag or has it in a condition. */
export const IN_USE = "An automatic email uses this tag, so it can't be deleted";
const inUseBy = (n: number) => (n === 1 ? IN_USE : "Automatic emails use this tag, so it can't be deleted");

const Body = styled(SheetBody)`
  && {
    display: flex;
    flex-direction: column;
    gap: var(--space-5);
  }
`;

const Section = styled.section`
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  min-width: 0;
`;

const Title = styled(SheetTitle)`
  overflow-wrap: anywhere;
`;

const Big = styled.p`
  display: flex;
  align-items: baseline;
  gap: var(--space-2);
  margin: 0;
  font-size: var(--text-xl);
  font-weight: var(--weight-medium);
  line-height: var(--leading-heading);
  font-variant-numeric: tabular-nums;

  & > span {
    font-size: var(--text-sm);
  }
`;

const Muted = styled.p`
  margin: 0;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
`;

const RoleHead = styled.h3`
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin: var(--space-2) 0 0;
  font-size: var(--text-sm);
  font-weight: var(--weight-regular);
  line-height: var(--leading-ui);
  color: var(--color-text-muted);
`;

const Emails = styled.ul`
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;

  & > li {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-width: 0;
    padding: var(--space-2) 0;
  }
  & > li + li {
    border-top: 1px solid var(--color-border);
  }
`;

const EmailName = styled(TextLink)`
  && {
    display: block;
    overflow-wrap: anywhere;
  }
`;

const End = styled.div`
  display: flex;
  margin-top: auto;
  padding-top: var(--space-2);
`;

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * One tag: its name and colour (saved as they change, like People's tag manager), how many people have it, the
 * automatic emails that use it by role, and Delete.
 */
export function TagPanel({
  tag,
  uses,
  names,
  offlineReason,
  onClose,
  onRename,
  onRecolor,
  onAskDelete,
  onRetryEmails,
  onRetryPeople,
}: {
  tag: TagItem | null;
  uses: TagEmailUse[] | null;
  /** Every tag's name, for the duplicate check. */
  names: string[];
  /** Set while offline: why changes are off. */
  offlineReason: (verb: string) => string | null;
  onClose: () => void;
  /** Saves the new name. Resolves to the server's error for the field, or null. */
  onRename: (tag: TagItem, to: string) => Promise<string | null>;
  onRecolor: (tag: TagItem, color: TagColor) => void;
  onAskDelete: (tag: TagItem) => void;
  onRetryEmails: () => void;
  onRetryPeople: () => void;
}) {
  return (
    <Sheet open={tag !== null} onOpenChange={(open) => !open && onClose()}>
      {tag && (
        <SheetContent aria-describedby={undefined}>
          <SheetHeader>
            <Title>{tag.name}</Title>
          </SheetHeader>
          <PanelBody
            key={tag.id}
            tag={tag}
            uses={uses}
            names={names}
            offlineReason={offlineReason}
            onRename={onRename}
            onRecolor={onRecolor}
            onAskDelete={onAskDelete}
            onRetryEmails={onRetryEmails}
            onRetryPeople={onRetryPeople}
          />
        </SheetContent>
      )}
    </Sheet>
  );
}

function PanelBody({
  tag,
  uses,
  names,
  offlineReason,
  onRename,
  onRecolor,
  onAskDelete,
  onRetryEmails,
  onRetryPeople,
}: Omit<React.ComponentProps<typeof TagPanel>, "tag" | "onClose"> & { tag: TagItem }) {
  const [draft, setDraft] = React.useState(tag.name);
  const [error, setError] = React.useState<string | null>(null);
  const cancelled = React.useRef(false);
  const colourLabel = React.useId();
  const peopleLabel = React.useId();
  const emailsLabel = React.useId();

  /* An Undo (or a save that failed) changes the name from outside: the field follows. */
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
    if (names.some((n) => n !== tag.name && sameName(n, next))) {
      setError(NAME_TAKEN);
      return;
    }
    setError(null);
    const failed = await onRename(tag, next);
    if (failed) setError(failed);
  }

  const renameOff = offlineReason("rename this tag");
  const deleteOff = offlineReason("delete this tag") ?? (uses?.length ? inUseBy(uses.length) : null);

  return (
    <Body>
      {renameOff ? (
        <Field label="Name" disabled disabledReason={renameOff}>
          {(props) => <Input {...props} value={draft} readOnly />}
        </Field>
      ) : (
        <Field label="Name" error={error}>
          {(props) => (
            <Input
              {...props}
              value={draft}
              autoComplete="off"
              onChange={(e) => {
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
                } else if (e.key === "Escape" && draft !== tag.name) {
                  /* The first Escape puts the name back; the next one closes the panel. */
                  e.preventDefault();
                  e.stopPropagation();
                  cancelled.current = true;
                  setDraft(tag.name);
                  setError(null);
                }
              }}
              onBlur={() => {
                if (!cancelled.current) void save();
              }}
            />
          )}
        </Field>
      )}

      <Section aria-labelledby={colourLabel}>
        <GroupLabel id={colourLabel}>Colour</GroupLabel>
        <ColourPicker value={tag.color} onChange={(c) => c !== tag.color && onRecolor(tag, c)} labelledBy={colourLabel} disabledReason={offlineReason("change the colour")} />
      </Section>

      <Section aria-labelledby={peopleLabel}>
        <GroupLabel id={peopleLabel}>People</GroupLabel>
        {tag.people === null ? (
          <RegionFailed message="Couldn't load people" onRetry={onRetryPeople} />
        ) : (
          <>
            <Big>
              {tag.people.toLocaleString("en-CA")}
              <Quiet>{tag.people === 1 ? "person" : "people"}</Quiet>
            </Big>
            {tag.people > 0 && (
              <TextLink href={peopleHref(tag.name)}>
                Show in People
                <Icon icon={ArrowUpRight} size={14} />
              </TextLink>
            )}
          </>
        )}
      </Section>

      <Section aria-labelledby={emailsLabel}>
        <GroupLabel id={emailsLabel}>
          Automatic emails {uses && uses.length > 0 && <Quiet>{uses.length}</Quiet>}
        </GroupLabel>
        {uses === null ? (
          <RegionFailed message="Couldn't load automatic emails" onRetry={onRetryEmails} />
        ) : uses.length === 0 ? (
          <Muted>No automatic emails use this tag</Muted>
        ) : (
          TAG_ROLES.filter((role) => uses.some((u) => u.role === role)).map((role) => (
            <div key={role}>
              <RoleHead>
                <Icon icon={ROLE[role].icon} size={14} />
                {ROLE[role].label}
              </RoleHead>
              <Emails>
                {uses
                  .filter((u) => u.role === role)
                  .map((u) => (
                    <li key={u.id}>
                      <EmailName href={emailHref(u.id)}>{u.name.trim() || "Untitled automatic email"}</EmailName>
                      {u.draft && <Badge>Draft</Badge>}
                    </li>
                  ))}
              </Emails>
            </div>
          ))
        )}
      </Section>

      <End>
        {deleteOff ? (
          <DisabledReason reason={deleteOff}>
            <Button type="button" $variant="danger-outline" $size="sm" disabled>
              <Icon icon={Trash2} size={16} />
              Delete tag
            </Button>
          </DisabledReason>
        ) : (
          <Button type="button" $variant="danger-outline" $size="sm" onClick={() => onAskDelete(tag)}>
            <Icon icon={Trash2} size={16} />
            Delete tag
          </Button>
        )}
      </End>
    </Body>
  );
}

