"use client";

import { OfflineState } from "@/app/_components/OfflineState";
import { RouteError } from "@/components/patterns/RouteError";
import { errorCopy } from "@/lib/errorCopy";

/**
 * Catches what a section's own error.tsx can't: a failing layout, e.g. the admin layout when the signed-in
 * check fails. Without it people get Next's bare default error page. Never shows the raw error.
 */
export default function RootError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  if (typeof navigator !== "undefined" && !navigator.onLine) return <OfflineState page onRetry={retry} />;
  const c = errorCopy.admin.portal;
  return <RouteError title={c.title} body={c.body} escalation={c.escalation} retryLabel={c.retry} onRetry={retry} />;
}
