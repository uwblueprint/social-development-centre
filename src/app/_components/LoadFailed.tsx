"use client";

import { RouteError } from "@/components/patterns/RouteError";
import { updatePaymentCopy } from "@/features/payments/copy";
import { errorCopy } from "@/lib/errorCopy";

/** A public page whose record couldn't be read. Try again loads the same address, query string included. */
export function LoadFailed() {
  return (
    <RouteError
      title={updatePaymentCopy.unread.title}
      body={updatePaymentCopy.unread.description}
      escalation={{ text: "" }}
      retryLabel={errorCopy.admin.portal.retry}
      onRetry={() => window.location.reload()}
    />
  );
}
