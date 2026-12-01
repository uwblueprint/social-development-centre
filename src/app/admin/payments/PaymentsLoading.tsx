"use client";

import { styled } from "next-yak";
import { ListPage, ListPageHeader } from "@/components/patterns/ListPage";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/Tabs";
import { SkeletonBlock } from "../outbox/_components/Skeleton";
import { BODY, BODY_PHONE } from "./Chart";
import { BoxCard } from "./parts";
import { VisuallyHidden } from "./states";

/* Mirrors parts.tsx's Numbers, NumberCard and FigureLabel, and Chart.tsx's card head, so every box keeps its place. */
const Section = styled.div`
  padding-top: var(--space-4);
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  min-width: 0;
`;

const Numbers = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--space-4);

  @media (max-width: 599px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

const NumberCard = styled(BoxCard)`
  &&& {
    gap: var(--space-1);
  }
`;

const Label = styled.span`
  font-size: var(--text-sm);
  line-height: var(--leading-ui);
  color: var(--color-text-muted);
`;

const Line = styled.span<{ $height: string }>`
  display: flex;
  align-items: center;
  height: ${({ $height }) => $height};
`;

const Title = styled.span`
  font-size: var(--text-md);
  font-weight: var(--weight-medium);
  line-height: var(--leading-heading);
`;

const Head = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
`;

const Plot = styled.div`
  height: ${BODY};
  border-radius: var(--radius-md);
  background: var(--color-surface);

  @media (max-width: 767px) {
    height: ${BODY_PHONE};
  }
`;

/* PaymentsPage's HeaderControls: on narrow pages the two controls take a full-width row each. */
const Controls = styled.div`
  display: flex;
  gap: var(--space-2);

  @container (max-width: 640px) {
    flex-wrap: wrap;
    width: 100cqi;

    && > * {
      flex: 1 1 auto;
    }
  }
`;

const BUTTON_H = "calc(var(--space-6) + var(--space-1))";

/** Payments while it loads (loading.tsx): the header, tabs, number cards and chart cards in their real boxes. */
export function PaymentsLoading() {
  return (
    <ListPage aria-busy="true">
      <VisuallyHidden role="status">Loading payments</VisuallyHidden>
      <ListPageHeader
        title="Payments"
        actions={
          <Controls aria-hidden="true">
            <SkeletonBlock $width="calc(var(--space-8) * 3.5)" $height={BUTTON_H} $radius="var(--radius-md)" />
            <SkeletonBlock $width="calc(var(--space-8) * 3.125 + var(--space-1))" $height={BUTTON_H} $radius="var(--radius-md)" />
          </Controls>
        }
      />
      <div inert>
        <Tabs value="overview">
          <TabsList aria-label="Payments">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="transactions">Transactions</TabsTrigger>
          </TabsList>
          <Section aria-hidden="true">
              <Numbers>
                {["Raised in the last 12 months", "Active members", "Gifted memberships"].map((label) => (
                  <NumberCard key={label}>
                    <Label>{label}</Label>
                    <Line $height="calc(var(--text-xl) * var(--leading-heading))">
                      <SkeletonBlock $width="calc(var(--space-8) * 1.5)" $height="var(--space-5)" />
                    </Line>
                  </NumberCard>
                ))}
              </Numbers>
              {["Earned", "Earned by tier"].map((title) => (
                <BoxCard key={title}>
                  <Head>
                    <Title>{title}</Title>
                    <Line $height="calc(var(--text-sm) * var(--leading-ui))">
                      <SkeletonBlock $width="calc(var(--space-8) * 4)" />
                    </Line>
                  </Head>
                  <Plot />
                </BoxCard>
              ))}
          </Section>
        </Tabs>
      </div>
    </ListPage>
  );
}
