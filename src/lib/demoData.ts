/**
 * Whether the admin portal runs on demo data. On in `pnpm dev` and on preview builds with NEXT_PUBLIC_DEMO_DATA=1,
 * never in production: there every screen reads the real backend, and anything without one is hidden.
 * Each part that still has no backend is listed in docs/backend/admin-launch-gaps.md.
 */
export const DEMO_DATA =
  process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_DEMO_DATA === "1";
