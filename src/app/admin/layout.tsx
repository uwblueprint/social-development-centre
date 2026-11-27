import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminShell } from "./_components/AdminShell";
import { getCurrentAdmin } from "./_data/session";
import { StateLabOff, StateLabProvider } from "@/app/design/_state-lab/StateLabProvider";
import { DEMO_DATA } from "@/lib/demoData";

export const metadata: Metadata = {
  title: { template: "%s · Potluck", default: "Potluck" },
};

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  if (!(await getCurrentAdmin())) redirect("/login/admin");

  // The State lab (pnpm dev and demo previews only) lets a reviewer switch each page into its edge cases.
  const Lab = DEMO_DATA ? StateLabProvider : StateLabOff;
  return (
    <Lab>
      <AdminShell>{children}</AdminShell>
    </Lab>
  );
}
