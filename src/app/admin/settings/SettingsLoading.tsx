"use client";

import { styled } from "next-yak";
import { ListPage, ListPageHeader } from "@/components/patterns/ListPage";
import { SkeletonBlock } from "../outbox/_components/Skeleton";
import { Cell, Column, Row, Section, Sections, SectionTitle } from "./parts";

const VisuallyHidden = styled.span`
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
`;

/* A row label's line, level with the field beside it. */
const Label = styled.span`
  display: flex;
  align-items: center;
  height: var(--control-height);
`;

/* A section title's line: the heading plus the hint trigger's padding. */
const TitleLine = styled.span`
  display: flex;
  align-items: center;
  height: calc(var(--text-md) * var(--leading-heading) + var(--space-2));
`;

/** Settings while it loads (loading.tsx): the centred column, section titles and labelled fields in their real rows. */
export function SettingsLoading() {
  return (
    <ListPage aria-busy="true">
      <VisuallyHidden role="status">Loading settings</VisuallyHidden>
      <Column>
        <ListPageHeader title="Settings" />
        <Sections aria-hidden="true">
          {[3, 2].map((rows, s) => (
            <Section key={s}>
              <SectionTitle>
                <TitleLine>
                  <SkeletonBlock $width="calc(var(--space-8) * 1.5)" />
                </TitleLine>
              </SectionTitle>
              {Array.from({ length: rows }, (_, i) => (
                <Row key={i}>
                  <Label>
                    <SkeletonBlock $width="calc(var(--space-8) * 2)" />
                  </Label>
                  <Cell>
                    <SkeletonBlock $height="var(--control-height)" $radius="var(--radius-md)" />
                  </Cell>
                </Row>
              ))}
            </Section>
          ))}
        </Sections>
      </Column>
    </ListPage>
  );
}
