import { redirect } from "next/navigation";

/** People moved to /admin/people; old links and bookmarks still land there. */
export default async function MembersRedirect({ searchParams }: PageProps<"/admin/members">) {
  const params = new URLSearchParams();
  // A repeated param (?tag=a&tag=b) arrives as an array: keep each value as its own param.
  for (const [key, value] of Object.entries(await searchParams)) {
    for (const v of Array.isArray(value) ? value : value === undefined ? [] : [value]) params.append(key, v);
  }
  const query = params.toString();
  redirect(`/admin/people${query ? `?${query}` : ""}`);
}
