import { EmailListSkeleton } from "./_components/EmailList";

/** The list's own skeleton while the emails load, in the real rows' boxes. */
export default function Loading() {
  return <EmailListSkeleton takingLonger={false} />;
}
