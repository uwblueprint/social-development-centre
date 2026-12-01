import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignupLinksLoading } from "@/features/signup-links/SignupLinksLoading";
import { requireAdmin } from "@/features/auth/session";
import { demoSignupLinks } from "@/features/signup-links/demo";
import { listSignupLinks } from "@/features/signup-links/queries";
import { SignupLinksPage } from "@/features/signup-links/SignupLinksPage";
import { DEMO_DATA } from "@/lib/demoData";

export const metadata: Metadata = { title: "Signup links" };

/** With demo data on, preview the other states with ?state=empty or ?state=loading. ?create=1 opens the create dialog. */
export default async function SignupLinksRoute({ searchParams }: PageProps<"/admin/signup-links">) {
  const { state, create, tab } = await searchParams;
  // The join page editor was a tab here; it's its own section now.
  if (tab === "join") redirect("/admin/join-page");
  const startCreating = create === "1";
  if (DEMO_DATA) {
    if (state === "loading") return <SignupLinksLoading />;
    return <SignupLinksPage demo links={state === "empty" ? [] : demoSignupLinks} startCreating={startCreating} />;
  }
  await requireAdmin();
  // A failed read throws to the admin error boundary, which says so and offers Try again.
  const links = await listSignupLinks();
  return <SignupLinksPage links={links} startCreating={startCreating} />;
}
