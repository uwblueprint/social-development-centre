import { OutboxLoading } from "./_components/OutboxPage";

/** While the Outbox loads: its own list and calendar skeletons, so nothing moves when the data arrives. */
export default function Loading() {
  return <OutboxLoading />;
}
