import { BookOpen, ClipboardList, CreditCard, LayoutTemplate, Link2, Mail, Send, Settings, Tags, UserCog, UsersRound } from "lucide-react";
import type { SidebarNavItem } from "@/components/patterns/Sidebar";
import type { AdminSection } from "../_data/types";
import type { SearchPage } from "@/features/search/SearchPalette";

/**
 * The admin sidebar: every section at /admin/<section>, in order. `description` shows as a delayed tooltip on
 * the sidebar item. Grouped by what staff do there (PM, 28 Nov): day-to-day work first, then
 * "Set up" (pages changed now and then), then "Insights" (pages to look at).
 */
const sections: {
  key: AdminSection;
  label: string;
  description: string;
  icon: SidebarNavItem["icon"];
  href: string;
  /** Other words that find this section in the search palette. Never shown. */
  keywords?: string[];
  /** Starts a group with this heading, under a line: "Set up" (changed now and then) or "Insights" (to look at). */
  group?: string;
  /** Shown at the bottom of the sidebar, above Documentation, instead of with the main sections. */
  footer?: true;
}[] = [
  {
    key: "members",
    label: "People",
    description: "Everyone in SDC's community.",
    icon: UsersRound,
    href: "/admin/people",
    keywords: ["members", "community", "directory"],
  },
  {
    key: "outbox",
    label: "Outbox",
    description: "Review emails before they send.",
    icon: Send,
    href: "/admin/outbox",
    keywords: ["review", "queue", "scheduled"],
  },
  {
    key: "automatic-emails",
    label: "Automatic emails",
    description: "Emails that send themselves on a schedule.",
    icon: Mail,
    href: "/admin/automatic-emails",
    group: "Set up",
    keywords: ["schedule", "templates"],
  },
  {
    key: "tags",
    label: "Tags",
    description: "Group people and choose who gets automatic emails.",
    icon: Tags,
    href: "/admin/tags",
    keywords: ["labels", "groups", "categories"],
  },
  {
    key: "join-page",
    label: "Join page",
    description: "What people see when they join SDC.",
    icon: LayoutTemplate,
    href: "/admin/join-page",
    keywords: ["join", "benefits", "membership page", "tiers"],
  },
  {
    key: "payments",
    label: "Payments",
    description: "Insights on membership payments through PayPal.",
    icon: CreditCard,
    href: "/admin/payments",
    group: "Insights",
    keywords: ["paypal", "money", "membership fees"],
  },
  {
    key: "community-survey",
    label: "Community survey",
    description: "Learn more about your community.",
    icon: ClipboardList,
    href: "/admin/community-survey",
    keywords: ["intake form", "questions", "responses", "answers", "survey", "form"],
  },
  {
    key: "signup-links",
    label: "Signup links",
    description: "Links people use to join SDC.",
    icon: Link2,
    href: "/admin/signup-links",
    keywords: ["join", "sign up", "invite"],
  },
  {
    key: "admins",
    label: "Admins",
    description: "People who can use this portal.",
    icon: UserCog,
    href: "/admin/admins",
    keywords: ["team", "staff"],
    footer: true,
  },
  {
    key: "settings",
    label: "Settings",
    description: "Your name and your account.",
    icon: Settings,
    href: "/admin/settings",
    keywords: ["account", "preferences", "alerts"],
    footer: true,
  },
];

/** `items` are the main sections; `footerItems` sit at the bottom, above Documentation. */
export function adminNav(): { items: SidebarNavItem[]; footerItems: SidebarNavItem[] } {
  const links = sections.map((s) => ({
    footer: s.footer,
    item: { href: s.href, label: s.label, description: s.description, icon: s.icon, groupLabel: s.group },
  }));
  return {
    items: links.filter((l) => !l.footer).map((l) => l.item),
    footerItems: links.filter((l) => l.footer).map((l) => l.item),
  };
}

/** Every section as the search palette lists it (the same links as the sidebar), then Documentation. */
export function adminSearchPages(): SearchPage[] {
  const { items, footerItems } = adminNav();
  const keywords = new Map(sections.map((s) => [s.label, s.keywords]));
  return [
    ...[...items, ...footerItems].map(({ href, label, icon }) => ({ href, label, icon, keywords: keywords.get(label) })),
    { href: ADMIN_DOCS_HREF, label: "Documentation", icon: BookOpen, keywords: ["help", "guide", "docs", "how to"] },
  ];
}

export const ADMIN_DOCS_HREF = "/admin/documentation";
