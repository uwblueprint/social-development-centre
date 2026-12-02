"use client";

import * as React from "react";
import { recordSignupLinkClick } from "./actions";

/**
 * Counts a click for the signup link the join page was opened from. In the browser, after the page
 * shows, so link previews (which don't run scripts) aren't counted and it never blocks the page.
 */
export function SignupLinkClick({ source, visit }: { source: string; visit: string }) {
  // Strict Mode runs effects twice in development; the database also ignores a repeat for the same visit.
  const recorded = React.useRef(false);
  React.useEffect(() => {
    if (recorded.current) return;
    recorded.current = true;
    void recordSignupLinkClick(source, visit).catch(() => {});
  }, [source, visit]);
  return null;
}
