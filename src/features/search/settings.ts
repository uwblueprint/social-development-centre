import { ALERTS } from "@/app/admin/settings/data";
import { ALERTS as SENT_ALERTS } from "@/features/notifications/alerts";
import { settingTargetId } from "./targets";
import { DEMO_DATA } from "@/lib/demoData";

/** One row on a Settings page. `section` shows beside it in the palette. */
export interface SettingEntry {
  key: string;
  label: string;
  section: string;
  keywords?: readonly string[];
}

const DELETE: SettingEntry = {
  key: "delete-account",
  label: "Delete account",
  section: "Delete account",
  keywords: ["remove account", "close account", "leave"],
};

const FOOTER: SettingEntry = {
  key: "footer",
  label: "Email footer",
  section: "Email sending",
  keywords: ["signature", "sign-off", "sign off", "mailing address", "unsubscribe"],
};

const THEME: SettingEntry = { key: "theme", label: "Theme", section: "Appearance", keywords: ["dark mode", "light mode"] };

/** The rows on the Settings page. Each row's id comes from `settingTargetId(key)`. */
const DESIGN_SETTINGS: SettingEntry[] = [
    {
      key: "reply-to",
      label: "Reply-to address",
      section: "Email sending",
      keywords: ["reply", "replies", "email address"],
    },
    FOOTER,
    ...ALERTS.map((a) => ({
      key: `alert-${a.key}`,
      label: a.label,
      section: "Email alerts",
      keywords: ["alerts", "notifications", "email alerts"],
    })),
    { key: "name", label: "Your name", section: "Account", keywords: ["name", "first name", "last name"] },
    { key: "email", label: "Your email", section: "Account", keywords: ["sign in", "login"] },
    { ...THEME, section: "Account" },
    { key: "support", label: "Support", section: "Account", keywords: ["help", "support", "bug", "problem", "broken"] },
    DELETE,
];

const SETTINGS: Record<"admin" | "design", SettingEntry[]> = { admin: DESIGN_SETTINGS, design: DESIGN_SETTINGS };

const SETTINGS_PATH = { admin: "/admin/settings", design: "/admin/settings" } as const;

/** Alerts the backend sends; the others (nothing writes them yet) show on demo data only, on Settings and here. */
const SENT = new Set(SENT_ALERTS.map((a) => `alert-${a.key}`));

/** Rows with no backend yet; Settings hides them in production, so the palette does too. */
const NO_BACKEND = (key: string) => key === "reply-to" || key === "support" || (key.startsWith("alert-") && !SENT.has(key));

export function settingsFor(from: "admin" | "design") {
  return SETTINGS[from].filter((s) => DEMO_DATA || !NO_BACKEND(s.key)).map((s) => ({ ...s, href: `${SETTINGS_PATH[from]}#${settingTargetId(s.key)}` }));
}
