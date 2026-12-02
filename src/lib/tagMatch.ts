/** Longest tag name the database takes (`tags_name_check`). */
export const MAX_TAG_NAME = 60;

/** A tag name reduced for comparing: no case, spaces or punctuation ("Ride-for-Refuge " and "ride for refuge" match). */
export const tagKey = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** Edit distance, stopping early once it is past `max`. */
export function within(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

/** The existing tag a typed name means: the same name ignoring case, spaces and punctuation, else the one tag within 2 typos (names of 5+ characters). */
export function matchTag(name: string, known: string[]): string | undefined {
  const key = tagKey(name);
  if (!key) return undefined;
  const exact = known.find((k) => tagKey(k) === key);
  if (exact) return exact;
  if (key.length < 5) return undefined;
  const close = known.filter((k) => {
    const kk = tagKey(k);
    return kk.length >= 5 && within(key, kk, 2) <= 2;
  });
  return close.length === 1 ? close[0] : undefined;
}

/** The existing tag that is the same tag as `name`, ignoring case, spaces and punctuation (no typo allowance). */
export function existingTag(name: string, known: string[]): string | undefined {
  const key = tagKey(name);
  return key ? known.find((k) => tagKey(k) === key) : undefined;
}

/** True when `name` is the same tag as one in `known`, ignoring case, spaces and punctuation (no typo allowance). */
export const sameTag = (name: string, known: string[]) => known.some((k) => tagKey(k) === tagKey(name));
