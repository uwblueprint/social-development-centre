import { CircleDot, icons, type LucideIcon } from "lucide-react";

/*
 * The whole lucide-react set, by name, for the join page's icons. It's large, so only the admin editor
 * (client) and the join pages' server code import this; the member-facing client code gets icons already
 * rendered.
 */

const ICONS = icons as Record<string, LucideIcon>;

/** Every icon name, A to Z. */
export const ICON_NAMES = Object.keys(ICONS).sort((a, b) => a.localeCompare(b));

export const isIconName = (name: string) => Object.hasOwn(ICONS, name);

/** The icon with that name; a plain dot for a name lucide no longer has, so the page never breaks. */
export function iconByName(name: string): LucideIcon {
  return isIconName(name) ? ICONS[name] : CircleDot;
}

/** "UsersRound" → "users round": how people search and how screen readers hear it. */
export function iconWords(name: string) {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Za-z])([0-9])/g, "$1 $2")
    .toLowerCase();
}

/** Names whose words contain every word typed, those starting with it first. */
export function searchIcons(query: string): string[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ICON_NAMES;
  const joined = words.join("");
  const matches = ICON_NAMES.filter((n) => {
    const w = iconWords(n);
    return words.every((q) => w.includes(q)) || n.toLowerCase().includes(joined);
  });
  const starts = (n: string) => iconWords(n).startsWith(words[0]);
  return [...matches.filter(starts), ...matches.filter((n) => !starts(n))];
}
