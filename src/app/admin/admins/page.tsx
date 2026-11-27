import type { Metadata } from "next";
import { requireAdmin } from "@/features/auth/session";
import { listAdmins } from "@/features/admins/queries";
import { DEMO_DATA } from "@/lib/demoData";
import { AdminsPage } from "./AdminsPage";

export const metadata: Metadata = { title: "Admins" };

export default async function AdminsDesign() {
  if (DEMO_DATA) return <AdminsPage />;

  const me = await requireAdmin();
  // A failure throws to the admin error screen (Try again).
  const admins = await listAdmins();
  return (
    <AdminsPage
      initial={{
        meId: me.id,
        admins: admins.map((a) => ({ id: a.id, name: a.name ?? a.email, email: a.email, signedIn: a.hasSignedIn })),
      }}
    />
  );
}
