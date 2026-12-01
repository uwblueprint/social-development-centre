import type { Metadata } from "next";
import "@fontsource-variable/geist/wght.css";
import "@/components/ui/tokens";
// Every kit component's styles, first, so screens that restyle a kit component always load after them.
import "@/components/ui/kitStyles";
import { TooltipProvider } from "@/components/ui/Tooltip";
import { inputModalityScript } from "@/components/ui/inputModality";
import { sidebarBootScript } from "@/lib/sidebar";
import { themeBootScript } from "@/lib/theme";
// Temporary: the bug bash comment tool on every page. Delete this line and src/features/bug-bash/ after the bug bash.
import { BugBash } from "@/features/bug-bash/BugBash";

export const metadata: Metadata = {
  title: "Social Development Centre",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: the boot scripts may set data-theme or data-sidebar on <html> before React hydrates.
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript + sidebarBootScript }} />
        <script dangerouslySetInnerHTML={{ __html: inputModalityScript }} />
        {/* Switzer from Fontshare: 400 for text, 500 for headings (--weight-regular / --weight-medium). */}
        <link rel="preconnect" href="https://api.fontshare.com" />
        <link rel="preconnect" href="https://cdn.fontshare.com" crossOrigin="anonymous" />
        <link href="https://api.fontshare.com/v2/css?f[]=switzer@400,500&display=swap" rel="stylesheet" />
      </head>
      <body>
        <TooltipProvider>
          {children}
          <BugBash />
        </TooltipProvider>
      </body>
    </html>
  );
}
