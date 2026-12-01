"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { isSurveyParam, parseSurveyView, surveyHref, type SurveyView } from "./view";

/**
 * The view from the address bar, and a way to change it. Changes use `router.replace`, so a filter or a tab
 * doesn't add a history entry; pass `how: "push"` for a view people expect Back to close.
 * `pending` is true while the server loads the next view (the real page); the old one stays on screen.
 */
/** `href` with the address's other params kept: changing the survey's view must not drop what isn't the survey's. */
function keepOthers(href: string, searchParams: URLSearchParams): string {
  const [path, query = ""] = href.split("?");
  const params = new URLSearchParams(query);
  searchParams.forEach((value, name) => {
    if (!isSurveyParam(name) && !params.has(name)) params.append(name, value);
  });
  const search = params.toString().replace(/%2C/gi, ",").replace(/%3A/gi, ":");
  return search ? `${path}?${search}` : path || "?";
}

export function useSurveyView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = React.useTransition();
  const view = React.useMemo(() => parseSurveyView(searchParams), [searchParams]);

  const href = React.useCallback(
    (patch: Partial<SurveyView> = {}) => keepOthers(surveyHref(view, patch, pathname), searchParams),
    [view, pathname, searchParams],
  );
  const set = React.useCallback(
    (patch: Partial<SurveyView>, how: "replace" | "push" = "replace") => {
      startTransition(() => router[how](keepOthers(surveyHref(view, patch, pathname), searchParams), { scroll: false }));
    },
    [view, pathname, searchParams, router],
  );
  return { view, set, href, pending };
}
