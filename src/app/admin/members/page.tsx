import { redirect } from "next/navigation";
import { normalizePeopleParams, PATHS, withQuery } from "@/lib/links";

/** People moved to /admin/people; old links and bookmarks still land there, in People's current URL form. */
export default async function MembersRedirect({ searchParams }: PageProps<"/admin/members">) {
  const params = new URLSearchParams();
  // A repeated param (?tag=a&tag=b) arrives as an array: keep each value as its own param.
  for (const [key, value] of Object.entries(await searchParams)) {
    for (const v of Array.isArray(value) ? value : value === undefined ? [] : [value]) params.append(key, v);
  }
  redirect(withQuery(PATHS.people, normalizePeopleParams(params)));
}
