"use client";

import { styled } from "next-yak";
import { ListPage, ListPageHeader } from "@/components/patterns/ListPage";
import { List, ListRow } from "@/components/ui/ListRow";
import { Table, type TableColumn } from "@/components/ui/Table";
import { SkeletonBlock } from "@/app/admin/outbox/_components/Skeleton";

const VisuallyHidden = styled.span`
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
`;

/* SignupLinksPage's breakpoint: a table on wide screens, a list on phones. */
const DesktopOnly = styled.div`
  @media (max-width: 767px) {
    display: none;
  }
`;

const MobileOnly = styled.div`
  margin-inline: calc(var(--space-2) * -1);

  @media (min-width: 768px) {
    display: none;
  }
`;

const Lines = styled.span`
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  flex: 1;
  min-width: 0;
`;

const Line = styled.span<{ $height: string }>`
  display: flex;
  align-items: center;
  height: ${({ $height }) => $height};
`;

const Actions = styled.div`
  display: flex;
  gap: var(--space-2);
`;

const BUTTON_H = "calc(var(--space-6) + var(--space-1))";
const ROWS = [0, 1, 2, 3, 4, 5];
const NAMES = ["55%", "40%", "65%", "50%", "45%", "60%"];

/* The real table's columns and widths (SignupLinksPage), with placeholders in the cells. */
const columns: TableColumn<number>[] = [
  { key: "name", header: "Name", width: "calc(var(--space-8) * 6.25)", render: (i) => <SkeletonBlock $width={NAMES[i]} /> },
  { key: "clicks", header: "Clicks", width: "calc(var(--space-8) * 1.875)", render: () => <SkeletonBlock $width="var(--space-6)" /> },
  { key: "joins", header: "Joins", width: "calc(var(--space-8) * 1.875)", render: () => <SkeletonBlock $width="var(--space-5)" /> },
  { key: "conversion", header: "Conversion", width: "calc(var(--space-8) * 2.25)", render: () => <SkeletonBlock $width="var(--space-6)" /> },
  { key: "actions", header: "", width: "calc(var(--space-8) * 1.75)", render: () => null },
];

/** Signup links while they load: the title, actions, table header and rows in their real boxes. */
export function SignupLinksLoading() {
  return (
    <ListPage aria-busy="true">
      <VisuallyHidden role="status">Loading signup links</VisuallyHidden>
      <ListPageHeader
        title="Signup links"
        actions={
          <Actions aria-hidden="true">
            <SkeletonBlock $width="calc(var(--space-8) * 2 - var(--space-2))" $height={BUTTON_H} $radius="var(--radius-md)" />
            <SkeletonBlock $width="calc(var(--space-8) * 2 - var(--space-1))" $height={BUTTON_H} $radius="var(--radius-md)" />
          </Actions>
        }
      />
      <div inert aria-hidden="true">
        <DesktopOnly>
          <Table columns={columns} rows={ROWS} getRowId={String} rowFocusable={false} />
        </DesktopOnly>
        <MobileOnly>
          <List>
            {ROWS.map((i) => (
              <ListRow key={i}>
                <Lines>
                  <Line $height="calc(var(--text-sm) * var(--leading-ui))">
                    <SkeletonBlock $width={NAMES[i]} />
                  </Line>
                  <Line $height="calc(var(--text-xs) * var(--leading-ui))">
                    <SkeletonBlock $width="45%" $height="var(--space-2)" />
                  </Line>
                </Lines>
              </ListRow>
            ))}
          </List>
        </MobileOnly>
      </div>
    </ListPage>
  );
}
