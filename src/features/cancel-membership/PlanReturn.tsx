"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/Button";
import { unsubscribeCopy as shared } from "@/features/unsubscribe/copy";
import { InfoPanel, Note, Template } from "@/features/unsubscribe/parts";
import { cancelCopy as copy } from "./copy";
import type { PlanReturn as Result } from "./payLess";

const KEY = "sdc-cancel-page";
const CANCEL_PAGE = /^\/cancel\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Before leaving for PayPal: this tab remembers its cancel page, so PayPal's links never need the person's token. */
export function rememberCancelPage() {
  try {
    if (CANCEL_PAGE.test(window.location.pathname)) window.sessionStorage.setItem(KEY, window.location.pathname);
  } catch {}
}

function offerPage(): string | null {
  try {
    const page = window.sessionStorage.getItem(KEY);
    return page && CANCEL_PAGE.test(page) ? `${page}?step=offer&reason=budget` : null;
  } catch {
    return null;
  }
}

const never = () => () => {};

/**
 * Where PayPal sends them back after "Confirm plan change" (/cancel/plan/<the request's token>). Read only. Leaving
 * PayPal without approving (`left`) goes straight back to the offer on their cancel page.
 */
export function PlanReturn({ result, left }: { result: Result; left: boolean }) {
  const back = useSyncExternalStore(never, offerPage, () => null);
  const hydrated = useSyncExternalStore(never, () => true, () => false);
  const leaving = left && result.status !== "unknown" && back !== null;

  useEffect(() => {
    if (leaving && back) window.location.replace(back);
  }, [leaving, back]);

  if (result.status === "unknown") {
    return (
      <Template screenKey="broken" heading={shared.brokenLink.heading} line={copy.brokenLink.line}>
        <Note>{copy.brokenLink.help}</Note>
      </Template>
    );
  }
  if (leaving || (left && !hydrated)) return null;

  if (result.status === "switched" && !left) {
    return (
      <Template
        emoji={copy.emoji.switched}
        screenKey="switched"
        heading={copy.switched.heading(result.tier)}
        line={copy.switched.body(result.renewsOn, result.price)}
      />
    );
  }

  return (
    <Template
      screenKey="unconfirmed"
      heading={copy.offer.budget.heading}
      actions={
        back && (
          <Button type="button" onClick={() => window.location.assign(back)}>
            {copy.offer.budget.goBack}
          </Button>
        )
      }
    >
      <InfoPanel>{copy.offer.budget.notConfirmed}</InfoPanel>
      {hydrated && !back && <Note>{copy.brokenLink.line}</Note>}
    </Template>
  );
}
