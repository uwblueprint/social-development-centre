/*
 * The community photo on demo data. Nothing here touches a server: uploads stay in this browser, and the published
 * photo lasts until the page reloads. The backend this stands in for is in docs/launch/backend-needed.md, section 8
 * ("Community photo"); until it exists the section is hidden in production.
 */

/** The photo at the top of the referral page, and its alt text. */
export interface CommunityPhoto {
  /** Where the browser loads it from. Demo: an object URL for the picked file. */
  url: string;
  fileName: string;
  alt: string;
}

export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
export const ALT_MAX_LENGTH = 250;

export const samePhoto = (a: CommunityPhoto | null, b: CommunityPhoto | null) =>
  (a?.url ?? null) === (b?.url ?? null) && (a?.alt.trim() ?? "") === (b?.alt.trim() ?? "");

/** Demo: what's published, kept for this browser session. Starts with no photo. */
let published: CommunityPhoto | null = null;

export const currentCommunityPhoto = () => published;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Uploads the file so it can be previewed; it only replaces the live photo on Publish.
 * Demo: takes a second, and fails for any file whose name contains "fail", so that state can be tried.
 */
export async function uploadCommunityPhoto(file: File, url: string): Promise<{ ok: true; url: string } | { ok: false }> {
  await wait(1000);
  return /fail/i.test(file.name) ? { ok: false } : { ok: true, url };
}

/** Makes the uploaded photo and its alt text live, or removes the photo when given `null`. Demo: always works. */
export async function saveCommunityPhoto(photo: CommunityPhoto | null): Promise<{ ok: boolean }> {
  await wait(400);
  published = photo ? { ...photo, alt: photo.alt.trim() } : null;
  return { ok: true };
}
