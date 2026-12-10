import "server-only";

/** The site address for links that are emailed or saved: `APP_ORIGIN` when it's a valid http(s) address, else `fallback`. */
export function appOrigin<T extends string | null>(fallback: T): string | T {
  const value = process.env.APP_ORIGIN?.trim();
  if (!value) return fallback;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.origin : fallback;
  } catch {
    return fallback;
  }
}
