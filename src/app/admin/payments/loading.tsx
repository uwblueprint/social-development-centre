import { PaymentsLoading } from "./PaymentsLoading";

/** While Payments loads: its own header, tabs and cards, so nothing moves when the numbers arrive. */
export default function Loading() {
  return <PaymentsLoading />;
}
