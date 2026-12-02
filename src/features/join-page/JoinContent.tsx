import type * as React from "react";
import { styled } from "next-yak";
import { Icon } from "@/components/ui/Icon";
import { iconByName } from "./icons";
import type { JoinPageItem } from "./model";

/*
 * The join page's content as the /join steps show it. Server components: the icons are looked up by name
 * here, so the whole icon set never reaches the browser.
 */

const Lede = styled.p`
  margin: 0;
  font-size: var(--text-md);
  line-height: var(--leading-body);
  color: var(--color-text-muted);
  overflow-wrap: anywhere;
`;

const Box = styled.section`
  width: 100%;
  box-sizing: border-box;
  padding: var(--space-5) var(--space-5) var(--space-2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);

  & > h2 {
    margin: 0;
    font-size: var(--text-md);
    font-weight: var(--weight-medium);
    line-height: var(--leading-heading);
    color: var(--color-text);
  }
`;

const List = styled.ul`
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;

  & > li + li {
    border-top: 1px solid var(--color-border);
  }
`;

const Item = styled.li`
  display: flex;
  gap: var(--space-3);
  align-items: flex-start;
  padding: var(--space-4) 0;
  font-size: var(--text-sm);
  line-height: var(--leading-ui);
  color: var(--color-text-muted);
  overflow-wrap: anywhere;

  & > svg {
    flex: none;
    margin-top: 1px;
    color: var(--color-primary);
  }
  & strong {
    display: block;
    margin-bottom: var(--space-1);
    font-weight: var(--weight-medium);
    color: var(--color-text);
  }
`;

export function JoinLede({ children }: { children: string }) {
  return <Lede>{children}</Lede>;
}

function Items({ items }: { items: JoinPageItem[] }) {
  return (
    <List>
      {items.map((item) => (
        <Item key={item.id}>
          <Icon icon={iconByName(item.icon)} size={20} />
          <span>
            <strong>{item.name}</strong>
            {item.description}
          </span>
        </Item>
      ))}
    </List>
  );
}

export function JoinBenefits({ benefits }: { benefits: JoinPageItem[] }) {
  return (
    <Box aria-labelledby="membership-benefits">
      <h2 id="membership-benefits">Membership benefits</h2>
      <Items items={benefits} />
    </Box>
  );
}

/** Nothing at all with no steps: the section is left out. */
export function JoinNextSteps({ steps }: { steps: JoinPageItem[] }) {
  if (steps.length === 0) return null;
  return (
    <Box aria-labelledby="next-steps">
      <h2 id="next-steps">What happens next</h2>
      <Items items={steps} />
    </Box>
  );
}

/** An item with its icon already drawn, for client components (Justin's join and welcome pages). */
export interface ShownItem {
  id: string;
  icon: React.ReactNode;
  name: string;
  description: string;
}

export function withIcons(items: JoinPageItem[], size = 20): ShownItem[] {
  return items.map((i) => ({ id: i.id, icon: <Icon icon={iconByName(i.icon)} size={size} />, name: i.name, description: i.description }));
}
