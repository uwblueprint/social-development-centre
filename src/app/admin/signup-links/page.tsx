import type { Metadata } from "next";
import { PageLoading } from "@/components/patterns/PageLoading";
import { requireAdmin } from "@/features/auth/session";
import { getJoinPage } from "@/features/join-page/queries";
import { demoSignupLinks } from "@/features/signup-links/demo";
import { listSignupLinks } from "@/features/signup-links/queries";
import { SignupLinksPage } from "@/features/signup-links/SignupLinksPage";
import { DEMO_DATA } from "@/lib/demoData";
import { JoinPageDemo } from "./JoinPageDemo";

export const metadata: Metadata = { title: "Signup links" };

/**
 * With demo data on, preview the other states with ?state=empty or ?state=loading. ?create=1 opens the create dialog.
 * ?tab=join opens the Join page tab: demo data only until the join page's content has storage
 * (docs/backend/launch-gaps/join-page.md). Connecting it: load getJoinPage() below and pass the editor with
 * publishJoinPage as `joinPage`.
 */
export default async function SignupLinksRoute({ searchParams }: PageProps<"/admin/signup-links">) {
  const { state, create } = await searchParams;
  const startCreating = create === "1";
  if (DEMO_DATA) {
    if (state === "loading") return <PageLoading title="Signup links" />;
    const { content } = await getJoinPage();
    return (
      <SignupLinksPage
        demo
        links={state === "empty" ? [] : demoSignupLinks}
        startCreating={startCreating}
        joinPage={<JoinPageDemo published={content} />}
      />
    );
  }
  await requireAdmin();
  // A failed read throws to the admin error boundary, which says so and offers Try again.
  const links = await listSignupLinks();
  return <SignupLinksPage links={links} startCreating={startCreating} />;
}
