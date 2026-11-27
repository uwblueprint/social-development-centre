import "server-only";
import { DEMO_DATA } from "@/lib/demoData";
import { DEFAULT_JOIN_PAGE, readContent, type JoinPageContent } from "./model";
import { demoStore } from "./store";

export interface JoinPageData {
  content: JoinPageContent;
  /** When it was last published; null while the page still shows today's copy. */
  publishedAt: string | null;
}

/**
 * The join page's content, for the join pages and the admin editor. With demo data it's whatever was
 * published since the dev server started. Without, there's no storage yet, so it's today's copy until
 * `get_join_page` exists (docs/backend/launch-gaps/join-page.md: call it here and pass the row to readContent).
 */
export async function getJoinPage(): Promise<JoinPageData> {
  if (DEMO_DATA) {
    const store = demoStore();
    return { content: readContent(store.content), publishedAt: store.publishedAt };
  }
  return { content: DEFAULT_JOIN_PAGE, publishedAt: null };
}
