"use client";

import { styled } from "next-yak";
import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import type { SurveyVersion } from "@/features/community-survey/model";
import { shortDate } from "./editorState";

const Bar = styled.div`
  position: sticky;
  top: 0;
  z-index: var(--z-sticky);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2) var(--space-4);
  padding: var(--space-3) 0;
  background: var(--color-bg);
  border-bottom: 1px solid var(--color-border);

  /* The page colour runs past the bar's ends while it sticks, so drag handles hanging in the gutter scroll under it.
     The line stays the content's width. */
  &::before {
    content: "";
    position: absolute;
    inset: 0 calc(var(--space-8) * -1) 1px;
    background: var(--color-bg);
    z-index: -1;
  }

  /* Narrow: only as far as the page gutter, so nothing paints past the screen's edge. */
  @media (max-width: 767px) {
    &::before {
      inset: 0 calc(var(--space-4) * -1) 1px;
    }
  }
`;

const Status = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1) var(--space-3);
  min-width: 0;
  font-size: var(--text-sm);
  line-height: var(--leading-ui);
  color: var(--color-text-muted);
`;

const Lead = styled.span`
  color: var(--color-text);
  font-weight: var(--weight-medium);
`;

const Quiet = styled.span`
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  font-size: var(--text-xs);

  &[data-tone="danger"] {
    color: var(--color-danger);
  }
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

const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
`;

interface PublishBarProps {
  published: SurveyVersion | null;
  /** The questions differ from what's published. */
  changed: boolean;
  /** Questions that can't be published yet, shown after a try. */
  problems: number;
  publishing: boolean;
  /** The version publishing makes: the latest + 1, or 1. */
  nextVersion: number;
  onPublish: () => void;
}

export const PUBLISH_BUTTON_ID = "publish-version";
/** Where the cursor goes after a publish, when the button goes away. */
export const PUBLISH_STATUS_ID = "publish-status";

/** Which version people get, and the one thing to do about it. Nothing is saved until Publish. */
export function PublishBar({ published, changed, problems, publishing, nextVersion, onPublish }: PublishBarProps) {
  return (
    <Bar>
      <Status id={PUBLISH_STATUS_ID} tabIndex={-1}>
        {published ? (
          <span>
            <Lead>Version {published.number}</Lead> · Published {shortDate(published.publishedAt)}
          </span>
        ) : (
          <Lead>Not published yet</Lead>
        )}
        {problems > 0 && (
          <Quiet data-tone="danger" role="status">
            <Icon icon={CircleAlert} size={14} />
            {problems === 1 ? "Fix 1 question to publish" : `Fix ${problems} questions to publish`}
          </Quiet>
        )}
      </Status>
      {(changed || !published) && (
        <Actions>
          <Button
            id={PUBLISH_BUTTON_ID}
            type="button"
            onClick={() => !publishing && onPublish()}
            aria-busy={publishing || undefined}
            aria-disabled={publishing || undefined}
          >
            <Labels>
              <span aria-hidden={publishing || undefined}>Publish version {nextVersion}</span>
              <span aria-hidden={!publishing || undefined}>Publishing…</span>
            </Labels>
          </Button>
        </Actions>
      )}
    </Bar>
  );
}
