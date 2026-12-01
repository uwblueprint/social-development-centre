/**
 * A tag's colour: one of ten calm Tailwind hues with its --tag-* tokens, in palette order. No colour = the default grey.
 * Its own module (not Tag.tsx, a client file) so server code, like sorting tags while loading a page, can read it.
 */
export const TAG_COLORS = ["stone", "rose", "pink", "orange", "amber", "emerald", "teal", "sky", "indigo", "violet"] as const;
export type TagColor = (typeof TAG_COLORS)[number];
