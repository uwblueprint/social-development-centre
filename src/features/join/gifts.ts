import "server-only";

/**
 * "Support gifted memberships" on /join (docs/backend/join.md, "Gifted memberships"). On unless GIFTS_ENABLED is "0",
 * "false" or "off" on the server: then the checkbox is gone and startJoin refuses a gift. Read on the server only;
 * the browser never decides.
 */
export function giftsEnabled(): boolean {
  const value = process.env.GIFTS_ENABLED?.trim().toLowerCase();
  return value !== "0" && value !== "false" && value !== "off";
}
