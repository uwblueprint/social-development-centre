"use client";

import "@fontsource-variable/geist/wght.css";
import "@/components/ui/tokens";
import { RouteError } from "@/components/patterns/RouteError";
import { errorCopy } from "@/lib/errorCopy";

/** Last resort: the root layout itself failed. Renders its own document, so it brings the tokens with it. */
export default function GlobalError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const c = errorCopy.admin.portal;
  // Only admins escalate to BSF; anyone else just gets Try again.
  const isAdmin = typeof window !== "undefined" && window.location.pathname.startsWith("/admin");
  const escalation = isAdmin ? c.escalation : { text: "" };
  return (
    <html lang="en">
      <body>
        <title>Something went wrong</title>
        <RouteError title={c.title} body={c.body} escalation={escalation} retryLabel={c.retry} onRetry={retry} />
      </body>
    </html>
  );
}
