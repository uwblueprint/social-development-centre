const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Trimmed and lowercased, or null if it isn't an email address. */
export function normalizeEmail(input: string): string | null {
  const email = input.trim().toLowerCase();
  return EMAIL_PATTERN.test(email) ? email : null;
}

// The same rule as usable_email in the database (supabase/migrations/20261202000500_usable_email.sql).
const USABLE_PATTERN = /^[^\s@,;:"<>()[\]\\\u0000-\u001f\u007f-\u009f­​-‏‪-‮⁠-⁩﻿]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/;

/**
 * Trimmed and lowercased, or null if it isn't one plain address we could store and email: no spaces, separators,
 * quotes, brackets, invisible characters or "mailto:", and a domain of letters, digits and hyphens joined by single dots.
 */
export function usableEmail(input: string): string | null {
  const email = input.trim().toLowerCase();
  return email.length <= 254 && USABLE_PATTERN.test(email) ? email : null;
}
