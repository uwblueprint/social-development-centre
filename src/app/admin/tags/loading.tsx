import { ListPage, ListPageHeader } from "@/components/patterns/ListPage";
import { ListLoading } from "./parts";

/** While Tags loads: the title above the same ghost cards the page shows, in the real grid. */
export default function Loading() {
  return (
    <ListPage>
      <ListPageHeader title="Tags" />
      <ListLoading takingLonger={false} />
    </ListPage>
  );
}
