/** No Supabase credentials configured. */
const NO_KEYS = !process.env.NEXT_PUBLIC_SUPABASE_URL;

/**
 * Whether the admin portal runs on demo data instead of Supabase. On with NEXT_PUBLIC_DEMO_DATA=1 (reviewing
 * screens, the shareable demo deployment) and in `pnpm dev` without credentials (UI work, tests). Never set
 * NEXT_PUBLIC_DEMO_DATA in production. Off, every screen reads the real backend, and anything that has no backend
 * yet is hidden, never faked. What still has no backend: docs/launch/backend-needed.md.
 */
export const DEMO_DATA =
  process.env.NODE_ENV === "production"
    ? // A production build with Supabase keys always shows real data, even if the flag was set by mistake.
      NO_KEYS && process.env.NEXT_PUBLIC_DEMO_DATA === "1"
    : process.env.NEXT_PUBLIC_DEMO_DATA === "1" || NO_KEYS;

/**
 * No Supabase credentials at all: local UI work, or the shareable demo deployment (NEXT_PUBLIC_DEMO_DATA=1 and no
 * keys). Sign-in is skipped then, because there is no data to protect. A production build with credentials never
 * gets here.
 */
export const NO_BACKEND = NO_KEYS && DEMO_DATA;

/** The State lab and notifications lab: for reviewing in `pnpm dev`, never on a deployed build (the shareable demo included). */
export const SHOW_LABS = DEMO_DATA && process.env.NODE_ENV !== "production";
