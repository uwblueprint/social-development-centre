import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ListPage } from "@/components/patterns/ListPage";
import { getJoinPage } from "@/features/join-page/queries";
import { DEMO_DATA } from "@/lib/demoData";
import { JoinPageDemo } from "./JoinPageDemo";

export const metadata: Metadata = { title: "Join page" };

/**
 * The join page's heading, subheading, benefits and "What happens next" steps. Demo data only until the
 * content has storage (docs/backend/launch-gaps/join-page.md): without it this is a 404 and the sidebar
 * leaves the section out. Connecting it: requireAdmin(), load getJoinPage() and render the editor with
 * publishJoinPage.
 */
export default async function JoinPageRoute() {
  if (!DEMO_DATA) notFound();
  const { content } = await getJoinPage();
  return (
    <ListPage>
      <JoinPageDemo published={content} />
    </ListPage>
  );
}
