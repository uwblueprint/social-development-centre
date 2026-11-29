"use client";

import * as React from "react";
import { styled } from "next-yak";
import { CircleAlert, Lock, RefreshCw, RotateCw, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { useLabDelay } from "@/app/design/_state-lab/useStateLab";
import { Skeleton } from "./SheetStates";
import { ListPage, ListPageHeader } from "@/components/patterns/ListPage";
import { Table, type TableColumn, type TableSort } from "@/components/ui/Table";
import { SkeletonBlock } from "../outbox/_components/Skeleton";

/* ---------- page-wide banner: offline, reconnecting, signed out ---------- */

/* Info, not danger: nothing is broken. The icon and the words carry it, not the colour. */
const Banner = styled.div`
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-6);
  border-bottom: 1px solid var(--color-info-border);
  background: var(--color-info-subtle);
  color: var(--color-text);
  font-size: var(--text-sm);
  line-height: var(--leading-body);

  @media (max-width: 767px) {
    padding-inline: var(--space-4);
  }
`;

const BannerIcon = styled.span`
  flex: none;
  display: flex;
  color: var(--color-info);
`;

const BannerText = styled.span`
  flex: 1;
  min-width: 0;
`;

/** The live region stays mounted so its text is announced when it appears. */
export function StatusBanner({
  offline,
  reconnecting,
  signedOut,
  onSignIn,
}: {
  offline: boolean;
  reconnecting: boolean;
  signedOut: boolean;
  onSignIn: () => void;
}) {
  return (
    <div role="status">
      {offline ? (
        <Banner>
          <BannerIcon>
            <Icon icon={WifiOff} size={16} />
          </BannerIcon>
          <BannerText>You&apos;re offline. You can look around, but you&apos;ll need to reconnect to make changes.</BannerText>
        </Banner>
      ) : reconnecting ? (
        <Banner>
          <BannerIcon>
            <Icon icon={RefreshCw} size={16} />
          </BannerIcon>
          <BannerText>Reconnecting. Loading the latest changes…</BannerText>
        </Banner>
      ) : signedOut ? (
        <Banner>
          <BannerIcon>
            <Icon icon={Lock} size={16} />
          </BannerIcon>
          <BannerText>You&apos;ve been signed out. Sign in again to keep working. Your changes are still here.</BannerText>
          <Button type="button" $variant="outline" $size="sm" onClick={onSignIn}>
            Sign in again
          </Button>
        </Banner>
      ) : null}
    </div>
  );
}

/* ---------- loading ---------- */

const Slow = styled.p`
  margin: 0;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
`;

const VisuallyHidden = styled.span`
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
`;

/** A column of the table while it loads: the real table's key, label, width and alignment, with placeholder cells. */
export interface LoadingColumn {
  key: string;
  header: string;
  width?: string;
  align?: "left" | "right";
  resizable?: boolean;
  minWidth?: number;
  sortKey?: string;
}

/** The table's default columns (MemberDirectory's DEFAULT_COLUMNS), for the route's loading state, which can't read this browser's choice. */
const DEFAULT_LOADING_COLUMNS: LoadingColumn[] = [
  { key: "select", header: "", width: "var(--space-7)", resizable: false },
  { key: "name", header: "Name", width: "calc(var(--space-8) * 4)", sortKey: "name" },
  { key: "email", header: "Email", width: "calc(var(--space-8) * 4)", sortKey: "email" },
  { key: "tags", header: "Tags", width: "calc(var(--space-8) * 3.5)" },
  { key: "value", header: "Lifetime contribution", width: "calc(var(--space-8) * 2.75)", align: "right", sortKey: "value" },
  { key: "columnsMenu", header: "", width: "var(--space-7)", align: "right", resizable: false },
];

const LOADING_ROWS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const LOADING_SORT: TableSort = { key: "name", direction: "asc" };
const noSort = () => {};

/* Ends at the cell's right edge, like the right-aligned amounts. */
const EndBlock = styled(SkeletonBlock)`
  margin-inline-start: auto;
`;

/* The same 16px box as the row checkboxes. */
const CheckBlock = styled(SkeletonBlock)`
  width: var(--space-4);
  height: var(--space-4);
`;

function placeholder(col: LoadingColumn, row: number) {
  if (col.key === "columnsMenu") return null;
  if (col.key === "select") return <CheckBlock />;
  /* Some people have no tags, like the real list. */
  if (col.key === "tags") return row % 3 === 2 ? null : <SkeletonBlock $width="45%" $height="var(--space-5)" />;
  if (col.align === "right") return <EndBlock $width="40%" />;
  if (col.key === "name")
    return (
      <NameBlocks>
        <SkeletonBlock $width="55%" />
        <PhoneOnly $width="75%" $height="var(--space-2)" />
      </NameBlocks>
    );
  return <SkeletonBlock $width="70%" />;
}

/* Phones: the name cell shows the email under the name, as in MemberDirectory's MobileEmail. */
const NameBlocks = styled.span`
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
`;

const PhoneOnly = styled(SkeletonBlock)`
  display: none;

  @media (max-width: 639px) {
    display: block;
  }
`;

/* Phones: the same rule as MemberDirectory's ListWrap. Only the select, Name and columns-menu columns, and no minimum width. */
const TableBox = styled.div`
  @media (max-width: 639px) {
    &&& table {
      min-width: 0;
    }
    &&& :is(th, td):nth-child(n + 3):not(:last-child) {
      display: none;
    }
  }
`;

/**
 * The list while people load: the real table (same columns, widths, header and row height) with placeholder cells, so
 * nothing moves when the people arrive. Inert: nothing in it can be clicked or focused.
 */
export function ListLoading({
  takingLonger,
  columns = DEFAULT_LOADING_COLUMNS,
  columnWidths,
}: {
  takingLonger: boolean;
  columns?: LoadingColumn[];
  columnWidths?: Record<string, number>;
}) {
  const tableColumns: TableColumn<number>[] = columns.map((col) => ({ ...col, render: (row) => placeholder(col, row) }));
  return (
    <div aria-busy="true">
      <VisuallyHidden role="status">{takingLonger ? "Still loading. This is taking longer than usual." : "Loading people"}</VisuallyHidden>
      {takingLonger && <Slow aria-hidden="true">Still loading. This is taking longer than usual.</Slow>}
      <TableBox inert aria-hidden="true">
        <Table
          columns={tableColumns}
          rows={LOADING_ROWS}
          getRowId={String}
          rowFocusable={false}
          stickyColumns={2}
          resizable
          columnWidths={columnWidths}
          sort={LOADING_SORT}
          onSortChange={noSort}
        />
      </TableBox>
    </div>
  );
}

/* The quick-filter buttons (Tags, Joined, Membership, Tier, More filters) at their widths and the search's height. */
const FILTER_WIDTHS = [
  "calc(var(--space-8) + var(--space-3))",
  "calc(var(--space-8) + var(--space-5))",
  "calc(var(--space-8) * 2 - var(--space-1))",
  "calc(var(--space-8) + var(--space-2))",
  "calc(var(--space-8) + var(--space-7) + var(--space-1))",
];

const FilterBlocks = styled.div`
  display: flex;
  flex-wrap: nowrap;
  gap: var(--space-2);
  flex: none;
  max-width: 100%;
  overflow: hidden;
`;

/** Placeholders for the quick-filter buttons while the list loads (their options come from the list). */
export function FilterButtonsLoading() {
  return (
    <FilterBlocks aria-hidden="true">
      {FILTER_WIDTHS.map((width) => (
        <SkeletonBlock key={width} $width={width} $height="var(--control-height)" $radius="var(--radius-md)" />
      ))}
    </FilterBlocks>
  );
}

/* Mirrors MemberDirectory's FilterArea, ToolbarBox, Toolbar and SearchBox, so the route's loading state has the same rows. */
const FilterArea = styled.div`
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding-bottom: var(--space-3);
  border-bottom: 1px solid var(--color-border);
`;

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

const SearchBlock = styled(SkeletonBlock)`
  flex: 1 1 calc(var(--space-8) * 2);
  min-width: calc(var(--space-8) * 2);
  height: var(--control-height);
  border-radius: var(--radius-md);

  @container (max-width: 640px) {
    flex: none;
    min-width: 0;
  }
`;

/* "People" and a placeholder for its count, which arrives with the list. */
const TitleRow = styled.span`
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
`;

/* The kit Button's 36px, as --space-6 plus --space-1. */
const HeaderActions = styled.div`
  --button-h: calc(var(--space-6) + var(--space-1));
  display: flex;
  gap: var(--space-2);
`;

/** The whole People page while it loads (the route's loading.tsx): title, actions, search and filters, then the table. */
export function PeopleLoading() {
  return (
    <ListPage aria-busy="true">
      <ListPageHeader
        title={
          <TitleRow>
            People
            <SkeletonBlock aria-hidden="true" $width="calc(var(--space-5) + var(--space-1))" />
          </TitleRow>
        }
        actions={
          <HeaderActions aria-hidden="true">
            <SkeletonBlock $width="var(--button-h)" $height="var(--button-h)" $radius="var(--radius-md)" />
            <SkeletonBlock $width="var(--button-h)" $height="var(--button-h)" $radius="var(--radius-md)" />
            <SkeletonBlock $width="calc(var(--space-8) * 2.5 + var(--space-1))" $height="var(--button-h)" $radius="var(--radius-md)" />
          </HeaderActions>
        }
      />
      <FilterArea aria-hidden="true">
        <ToolbarBox>
          <Toolbar>
            <SearchBlock />
            <FilterButtonsLoading />
          </Toolbar>
        </ToolbarBox>
      </FilterArea>
      <ListLoading takingLonger={false} />
    </ListPage>
  );
}

/* ---------- failed, no permission ---------- */

const Alert = styled.div`
  display: contents;
`;

/** The list couldn't load. In the demo, Try again just shows the data. */
export function ListFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <Alert role="alert">
      <EmptyState
        icon={CircleAlert}
        title="Couldn't load people"
        description="Try again in a moment. If it keeps happening, tell an SDC admin."
        action={
          <Button type="button" $variant="secondary" onClick={onRetry}>
            <Icon icon={RotateCw} size={16} />
            Try again
          </Button>
        }
      />
    </Alert>
  );
}

/* Replaces the whole page when it can't be shown to this person. */
const Access = styled.main`
  display: grid;
  place-items: center;
  min-height: 100dvh;
  padding: var(--space-7) var(--space-5);
`;

/** No permission. (Not found is the app's own 404 page, not a state of this page.) */
export function AccessState() {
  return (
    <Access>
      <EmptyState
        icon={Lock}
        title="You don't have access to the People tab"
        description="Ask an SDC admin to give you access, then try again"
      />
    </Access>
  );
}

/* ---------- the Has tags filter's own failure ---------- */

const TagFailed = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--text-sm);
  color: var(--color-danger);
`;

export function TagsFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <TagFailed role="alert">
      <Icon icon={CircleAlert} size={16} />
      <span>Couldn&apos;t load tags</span>
      <Button type="button" $variant="outline" $size="sm" onClick={onRetry}>
        Try again
      </Button>
    </TagFailed>
  );
}

/* ---------- a filter's options loading ---------- */

/** How long a filter's options "load" when its popover opens, while Slow loading is on (ms). */
const OPTIONS_LOAD_FOR = 800;

const OptionSkeletons = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
`;

const OptionSkeleton = styled.div`
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-height: var(--menu-row-height);
  padding: 0 var(--space-2);
`;

/**
 * A filter popover's editor. With Slow loading on, the options and counts come "from the server": 4 placeholder rows
 * for a moment, a polite "Loading options" for assistive tech, and aria-busy on the region. Otherwise it shows the editor at once.
 * It mounts with the popover's content, so every open loads again.
 */
export function FilterOptionsLoader({ slow, children }: { slow: boolean; children: React.ReactNode }) {
  const loading = useLabDelay(OPTIONS_LOAD_FOR, slow);
  return (
    <div aria-busy={loading || undefined}>
      <VisuallyHidden role="status">{loading ? "Loading options" : ""}</VisuallyHidden>
      {loading ? (
        <OptionSkeletons aria-hidden="true">
          {["55%", "40%", "65%", "35%"].map((width) => (
            <OptionSkeleton key={width}>
              <Skeleton $width="var(--space-4)" $height="var(--space-4)" />
              <Skeleton $width={width} $height="var(--space-4)" />
            </OptionSkeleton>
          ))}
        </OptionSkeletons>
      ) : (
        children
      )}
    </div>
  );
}
