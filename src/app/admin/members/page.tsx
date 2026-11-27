import { redirect } from "next/navigation";

/** People moved to /admin/people; old links and bookmarks still land there. */
export default async function MembersRedirect({ searchParams }: PageProps<"/admin/members">) {
  const params = new URLSearchParams(await searchParams as Record<string, string>).toString();
  redirect(`/admin/people${params ? `?${params}` : ""}`);
}
