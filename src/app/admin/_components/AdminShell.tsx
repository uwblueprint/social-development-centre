"use client";

import { OfflineWatcher } from "@/app/_components/OfflineWatcher";
import type { ReactNode } from "react";
import { AppToastProvider } from "@/components/ui/Toast";
import { SidebarLayout } from "@/components/patterns/Sidebar";
import { ADMIN_DOCS_HREF, adminNav } from "./adminNav";
import { AdminSearchWithToast, useAdminSearch } from "./AdminSearch";
import { signOut } from "@/features/auth/actions";
import { NotificationsButton } from "@/features/notifications/NotificationsPanel";
import { serverNotifications } from "@/features/notifications/source";
import { DEMO_DATA, SHOW_LABS } from "@/lib/demoData";
import { useNotificationsLab } from "./notifications/NotificationsLab";

/** No section shows a count badge yet (owner decision 10); a count needs `count` plus a `countLabel` that explains it. */
export function AdminShell({ children }: { children: ReactNode }) {
  const { items, footerItems } = adminNav();
  const search = useAdminSearch();
  // On demo data (dev and previews) the bell reads the notifications lab, which also swaps in its edge cases.
  const notifications = useNotificationsLab();
  return (
    // One provider for the whole portal so a toast survives navigating from a form back to its list.
    <AppToastProvider>
      <OfflineWatcher />
      <SidebarLayout
        config={{
          product: { name: "Potluck" },
          navLabel: "Admin navigation",
          items,
          footerItems,
          docsHref: ADMIN_DOCS_HREF,
          headerActions: (
            <NotificationsButton
              source={DEMO_DATA ? notifications.source : serverNotifications}
              // Email alerts have no backend yet, so in production they aren't on Settings to link to.
              settingsHref={DEMO_DATA ? "/admin/settings#alerts" : "/admin/settings"}
            />
          ),
          onSignOut: () => void signOut("admin"),
          search: search.sidebar,
        }}
      >
        {children}
      </SidebarLayout>
      <AdminSearchWithToast open={search.open} onOpenChange={search.setOpen} />
      {SHOW_LABS && notifications.lab}
    </AppToastProvider>
  );
}
