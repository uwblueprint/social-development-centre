"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { styled } from "next-yak";
import { ClipboardList, MessageSquareText } from "lucide-react";
import { ListEmptyState } from "@/components/patterns/ListPage";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { List, ListRow } from "@/components/ui/ListRow";
import { Pagination } from "@/components/ui/Pagination";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/Sheet";
import { RemovableTag, TagList } from "@/components/ui/Tag";
import { Table, type TableColumn } from "@/components/ui/Table";
import { TruncatedText } from "@/components/ui/TruncatedText";
import { closePushedPanel, openPanelEntry, type PanelEntry } from "@/lib/panelHistory";
import { RESPONSES_PAGE_SIZE, RESPONSE_STATUSES, type Question, type ResponseFilters, type ResponsesData, type ResponseSummary } from "../model";
import { CLEARED_FILTERS, isFiltered, useSurveyView } from "../url";
import { VisuallyHidden } from "./charts";
import { ResponseMeta, ResponseView } from "./ResponseView";
import { inviteText, ordinal, shortDay, statusText } from "./responseText";

/*
 * Who answered, one row each: a list that opens a response in a side panel (master and detail, so the list
 * keeps its place). The shell above owns version, period and the filters on people; this tab adds status
 * (a column filter) and the drill-down from the Answers and Questions tabs (removable chips).
 */

const Stack = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  min-width: 0;

  /* Takes focus only as the last fallback when what had it is gone (tabIndex -1), so no ring. */
  &:focus {
    outline: none;
  }
`;

const NameButton = styled(Button)`
  display: block;
  width: 100%;
  height: auto;
  padding: 0;
  overflow: hidden;
  justify-content: flex-start;
  text-align: left;
  font-size: inherit;
  line-height: inherit;
  border-radius: var(--radius-sm);

  &:hover:not(:disabled),
  &:active:not(:disabled) {
    background: transparent;
    transform: none;
  }
`;

const DesktopOnly = styled.div`
  @media (max-width: 767px) {
    display: none;
  }
`;

/* ListRow pads its text by --space-2; cancel it so the names line up with the chips, as the table does. */
const MobileOnly = styled.div`
  margin-inline: calc(var(--space-2) * -1);

  @media (min-width: 768px) {
    display: none;
  }
`;

const RowText = styled.span`
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  min-width: 0;
`;

const RowMeta = styled.span`
  font-size: var(--text-xs);
  color: var(--color-text-muted);
`;

const Muted = styled.p`
  margin: 0;
  font-size: var(--text-sm);
  line-height: var(--leading-body);
  color: var(--color-text-muted);
`;

/* The fallback for a response whose person was deleted: muted, so it reads as a placeholder, not a name. */
const Placeholder = styled.span`
  color: var(--color-text-muted);
`;

/* Under the panel's title, above the status. */
const Email = styled.p`
  margin: 0 0 var(--space-2);
  font-size: var(--text-sm);
  line-height: var(--leading-ui);
  color: var(--color-text-muted);
  overflow-wrap: anywhere;
`;

/* A chip as wide as its text, down to the row's width; its text then ends in an ellipsis. */
const CHIP_STYLE: React.CSSProperties = { minWidth: 0, maxWidth: "100%" };

/**
 * Chip text for each active drill-down: the choice first, so it survives the truncation, then the question.
 * The question list comes from the page; without it a chip says what it filters.
 */
function drillDownChips(filters: Omit<ResponseFilters, "tag">, questions: Question[]) {
  const find = (id: string | null) => questions.find((q) => q.id === id);
  const chips: { key: "question" | "leftAt"; text: string }[] = [];
  const asked = find(filters.question);
  if (filters.question) {
    const choice = asked?.choices.find((c) => c.id === filters.choice)?.label ?? (filters.choice === "other" ? "Other" : filters.choice);
    const prompt = asked?.prompt ?? "A question";
    chips.push({ key: "question", text: choice ? `${choice} · ${prompt}` : prompt });
  }
  if (filters.leftAt) chips.push({ key: "leftAt", text: `Stopped at: ${find(filters.leftAt)?.prompt ?? "A question"}` });
  return chips;
}

/** A response whose person was deleted keeps its answers but not the name. */
const DELETED_PERSON = "Deleted person";

const rowButtonId = (responseId: string) => `response-${responseId}-open`;
const listRowId = (responseId: string) => `response-${responseId}-row`;

/** The element if it's on screen (not inside a display: none breakpoint wrapper). */
const shown = (el: HTMLElement | null) => (el && el.getClientRects().length > 0 ? el : null);

/** The open button for a response: the table's name on wide screens, the list row on narrow ones. */
const rowFor = (responseId: string) =>
  shown(document.getElementById(rowButtonId(responseId))) ?? shown(document.getElementById(listRowId(responseId)));

/** A person's name, or the muted fallback when they were deleted. */
function NameText({ name, tooltip = false }: { name: string; tooltip?: boolean }) {
  if (name) return <TruncatedText tooltip={tooltip}>{name}</TruncatedText>;
  return (
    <Placeholder>
      <TruncatedText>{DELETED_PERSON}</TruncatedText>
    </Placeholder>
  );
}

export function ResponsesTab({
  data,
  filters,
  questions = [],
  filtered: filteredByShell,
  nothingPublished = false,
  answeredVersion,
}: {
  data: ResponsesData;
  filters: Omit<ResponseFilters, "tag">;
  /** The tags the shell filters by. Not used here: the shell's filter bar owns them. */
  tags?: { id: string; name: string }[];
  /** Questions across versions, to word the drill-down chips. */
  questions?: Question[];
  /** Whether the shell's own filters (period, tags, people) narrow the list. Defaults to reading the address. */
  filtered?: boolean;
  /** No version has been published, so there's nothing anyone could answer yet. */
  nothingPublished?: boolean;
  /** An older version that has responses, when the newest has none. */
  answeredVersion?: number;
}) {
  const router = useRouter();
  const { view, set, pending } = useSurveyView();
  const stackRef = React.useRef<HTMLDivElement>(null);
  const chipsRef = React.useRef<HTMLDivElement>(null);

  // The response the panel shows, kept after it closes so focus can go back to its row (a panel opened from a
  // link has no opener), and whether this page opened it with a history entry, so closing goes Back instead of
  // leaving a dead Back press.
  const lastResponse = React.useRef<string | null>(null);
  const pushed = React.useRef<PanelEntry | null>(null);
  React.useEffect(() => {
    if (view.response !== null) lastResponse.current = view.response;
  }, [view.response]);

  const open = (r: ResponseSummary) => {
    lastResponse.current = r.id;
    pushed.current = openPanelEntry();
    set({ response: r.id }, "push");
  };
  const close = () => {
    const entry = pushed.current;
    pushed.current = null;
    if (entry && closePushedPanel(router, "response", entry)) return;
    set({ response: null });
  };

  /** Where focus goes when what had it is gone: the tab panel, else this tab. */
  const focusFallback = React.useCallback(() => {
    const panel = stackRef.current?.closest<HTMLElement>('[role="tabpanel"]');
    (panel ?? stackRef.current)?.focus();
  }, []);

  const chips = drillDownChips(filters, questions);
  const drilled = chips.length > 0;
  const filtered = drilled || filters.status !== null || filters.nth !== null || (filteredByShell ?? isFiltered(view));

  // Removing a chip unmounts its button. Once the chips re-render, focus the chip that took its place, else the
  // first column filter (wide screens), else the tab.
  const removedChip = React.useRef<number | null>(null);
  const chipKeys = chips.map((c) => c.key).join();
  React.useEffect(() => {
    const index = removedChip.current;
    if (index === null) return;
    removedChip.current = null;
    const buttons = chipsRef.current ? [...chipsRef.current.querySelectorAll<HTMLElement>("button")] : [];
    const next = buttons[Math.min(index, buttons.length - 1)];
    const headerFilter = shown(stackRef.current?.querySelector<HTMLElement>("thead button") ?? null);
    if (next) next.focus();
    else if (headerFilter) headerFilter.focus();
    else focusFallback();
  }, [chipKeys, focusFallback]);

  const columns: TableColumn<ResponseSummary>[] = [
    {
      key: "name",
      header: "Name",
      // The rest of the row: with every column sized, the table lays out fixed, so a long name truncates and
      // the columns after it are never pushed off the right edge.
      width: "auto",
      render: (r) => (
        <NameButton id={rowButtonId(r.id)} type="button" $variant="ghost" onClick={() => open(r)}>
          <NameText name={r.name} tooltip />
        </NameButton>
      ),
    },
    {
      key: "status",
      header: "Status",
      // As wide as the longest badge, "Stopped at 10 of 10".
      width: "176px",
      render: (r) => <Badge $variant={r.completedAt ? "success" : "neutral"}>{statusText(r)}</Badge>,
      filter: {
        label: "Status",
        options: [
          { value: "finished", label: "Finished" },
          { value: "unfinished", label: "Stopped" },
        ],
        selected: filters.status ? [filters.status] : [],
        onChange: (values) => set({ status: values.length === 1 ? (RESPONSE_STATUSES.find((s) => s === values[0]) ?? null) : null }),
      },
    },
    {
      key: "sent",
      header: "Sent",
      width: "96px",
      // Intake form answers were never sent; the Invite column says where they came from.
      render: (r) =>
        r.sentAt ? (
          shortDay(r.sentAt)
        ) : (
          <>
            <span aria-hidden="true">—</span>
            <VisuallyHidden>Not sent</VisuallyHidden>
          </>
        ),
    },
    {
      key: "nth",
      header: "Invite",
      width: "112px",
      render: (r) => (r.nth === null ? "Intake form" : ordinal(r.nth)),
    },
  ];

  function clearFilters() {
    set({ status: null, nth: null, question: null, choice: null, leftAt: null, ...CLEARED_FILTERS });
  }

  const pageCount = Math.max(1, Math.ceil(data.total / RESPONSES_PAGE_SIZE));
  const selected = data.selected && data.selected.id === view.response ? data.selected : null;

  // A page past the end (its last rows were filtered away, or an old link) goes to the last page instead.
  // Whether or not the rows came back for it, so the address always names the page on screen.
  const pastTheEnd = data.total > 0 && filters.page > pageCount;
  React.useEffect(() => {
    if (pastTheEnd) set({ page: pageCount });
  }, [pastTheEnd, pageCount, set]);

  // The same empty state as Answers and Sends.
  if (nothingPublished)
    return (
      <Stack ref={stackRef} tabIndex={-1}>
        <ListEmptyState
          items="responses"
          empty={{ icon: ClipboardList, title: "Nothing published yet", description: "Publish your questions to start collecting answers" }}
        />
      </Stack>
    );

  const empty = (
    <ListEmptyState
      items="responses"
      filtered={filtered ? "responses match these filters" : undefined}
      onClearFilters={clearFilters}
      empty={
        answeredVersion !== undefined && view.version === null
          ? {
              icon: MessageSquareText,
              title: "No responses to the newest version yet",
              description: `Version ${answeredVersion} has responses`,
              action: (
                <Button type="button" $variant="secondary" onClick={() => set({ version: answeredVersion })}>
                  View version {answeredVersion}
                </Button>
              ),
            }
          : { icon: MessageSquareText, title: "No responses yet" }
      }
    />
  );

  return (
    <Stack ref={stackRef} tabIndex={-1}>
      {drilled && (
        <TagList ref={chipsRef} role="group" aria-label="Showing only">
          {chips.map((chip, index) => (
            // The kit names a chip's remove button only from string children; this group gives it the full text.
            <TagList key={chip.key} role="group" aria-label={chip.text} style={CHIP_STYLE}>
              <RemovableTag
                style={CHIP_STYLE}
                onRemove={() => {
                  removedChip.current = index;
                  set(chip.key === "question" ? { question: null, choice: null } : { leftAt: null });
                }}
              >
                <TruncatedText tooltip>{chip.text}</TruncatedText>
              </RemovableTag>
            </TagList>
          ))}
        </TagList>
      )}

      <DesktopOnly>
        <Table
          columns={columns}
          rows={data.rows}
          getRowId={(r) => r.id}
          aria-label="Responses"
          busy={pending}
          empty={empty}
          emptyBelowHeader
          onRowClick={open}
          rowFocusable={false}
        />
      </DesktopOnly>
      <MobileOnly>
        {data.rows.length === 0 ? (
          empty
        ) : (
          <List>
            {data.rows.map((r) => (
              <ListRow key={r.id} id={listRowId(r.id)} onClick={() => open(r)}>
                <RowText>
                  <NameText name={r.name} />
                  <RowMeta>
                    {statusText(r)} · {inviteText(r)} · version {r.versionNumber}
                  </RowMeta>
                </RowText>
              </ListRow>
            ))}
          </List>
        )}
      </MobileOnly>

      <Pagination
        page={Math.min(filters.page, pageCount)}
        pageCount={pageCount}
        pageSize={RESPONSES_PAGE_SIZE}
        total={data.total}
        onPageChange={(page) => set({ page })}
      />

      <Sheet open={view.response !== null} onOpenChange={(next) => !next && close()}>
        <SheetContent
          // Back to the row that opened it, on whichever layout is showing. A panel opened from a link goes back
          // to its row when that's on this page, else to the tab, so focus never drops to the page.
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const row = lastResponse.current ? rowFor(lastResponse.current) : null;
            if (row) row.focus();
            else focusFallback();
          }}
        >
          <SheetHeader>
            <SheetTitle>{selected ? selected.name || <Placeholder>{DELETED_PERSON}</Placeholder> : "Response"}</SheetTitle>
            {selected && (
              <SheetDescription asChild>
                <div>
                  {/* Who, beyond the name; a deleted person has no email left. */}
                  {selected.name && selected.email && <Email>{selected.email}</Email>}
                  <ResponseMeta response={selected} />
                </div>
              </SheetDescription>
            )}
          </SheetHeader>
          {/* Focusable so the answers scroll from the keyboard when they run long. */}
          <SheetBody tabIndex={0} role="region" aria-label="Answers">
            {selected ? (
              <ResponseView response={selected} />
            ) : pending ? (
              <Muted aria-busy="true">Loading</Muted>
            ) : (
              <Muted>This response is no longer here</Muted>
            )}
          </SheetBody>
        </SheetContent>
      </Sheet>
    </Stack>
  );
}
