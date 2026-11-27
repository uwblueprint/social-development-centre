import { TAG_COLORS, type TagColor } from "@/components/ui/tagColors";

/**
 * The one order for tags anywhere they're listed (pickers, popovers, the tag manager, the Tags page): grouped by
 * colour in the kit's colour order, uncoloured (grey) tags last, then A to Z within each colour (PM, 27 Nov).
 */
export function sortTags<T>(tags: readonly T[], nameOf: (t: T) => string, colorOf: (t: T) => TagColor | undefined | null): T[] {
  const rank = (c: TagColor | undefined | null) => (c ? TAG_COLORS.indexOf(c) : TAG_COLORS.length);
  return [...tags].sort(
    (a, b) => rank(colorOf(a)) - rank(colorOf(b)) || nameOf(a).localeCompare(nameOf(b), "en", { sensitivity: "base", numeric: true }),
  );
}

/** For a list of names with a name → colour map, the shape most pickers use. */
export const sortTagNames = (names: readonly string[], colors: Record<string, TagColor | undefined>) =>
  sortTags(names, (n) => n, (n) => colors[n]);
