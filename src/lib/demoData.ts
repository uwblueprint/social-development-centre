/**
 * Whether the admin portal runs on demo data instead of Supabase. Off unless NEXT_PUBLIC_DEMO_DATA=1, which is
 * only for reviewing screens (e.g. `NEXT_PUBLIC_DEMO_DATA=1 pnpm dev`). Never set it in production. With it off,
 * every screen reads the real backend, and anything that has no backend yet is hidden, never faked.
 * What still has no backend: docs/backend/admin-launch-gaps.md.
 */
export const DEMO_DATA = process.env.NEXT_PUBLIC_DEMO_DATA === "1";

/**
 * No Supabase credentials at all: local UI work, or the shareable demo deployment (NEXT_PUBLIC_DEMO_DATA=1 and no
 * keys). Sign-in is skipped then, because there is no data to protect. A production build with credentials never
 * gets here.
 */
export const NO_BACKEND =
  !process.env.NEXT_PUBLIC_SUPABASE_URL && (process.env.NODE_ENV !== "production" || DEMO_DATA);
