import { ListPage } from "@/components/patterns/ListPage";
import { JoinPageEditorLoading } from "@/features/join-page/JoinPageEditor";

export default function Loading() {
  return (
    <ListPage>
      <JoinPageEditorLoading />
    </ListPage>
  );
}
