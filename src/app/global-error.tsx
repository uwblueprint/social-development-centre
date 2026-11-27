"use client";

import "@fontsource-variable/geist/wght.css";
import "@/components/ui/tokens";
import { RouteError } from "@/components/patterns/RouteError";
import { errorCopy } from "@/lib/errorCopy";

/** Last resort: the root layout itself failed. Renders its own document, so it brings the tokens with it. */
export default function GlobalError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const c = errorCopy.admin.portal;
  return (
    <html lang="en">
      <body>
        <title>Something went wrong</title>
        <RouteError title={c.title} body={c.body} escalation={c.escalation} retryLabel={c.retry} onRetry={retry} />
      </body>
    </html>
  );
}
