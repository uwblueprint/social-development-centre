import { redirect } from "next/navigation";

/** An email opens in the list's editor (?email=); links to /admin/automatic-emails/<id> still land there. */
export default async function AutomaticEmailRedirect({ params }: PageProps<"/admin/automatic-emails/[id]">) {
  const { id } = await params;
  redirect(`/admin/automatic-emails?email=${encodeURIComponent(id)}`);
}
