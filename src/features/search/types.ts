import type { DocEntry } from "@/features/documentation/search";

/** What the search route sends: just enough to find and open each record. */
export interface PersonHit {
  id: string;
  name: string | null;
  email: string;
}

export interface EmailHit {
  id: string;
  name: string;
}

/** Each group loads, or fails, on its own, so one failing never hides the other. */
export type Loaded<T> = { status: "ok"; items: T[] } | { status: "error" };

/** A Documentation section, as the documentation search reads it. */
export type DocHit = DocEntry;

export interface SearchIndex {
  /** Documentation guide sections. Extra: the palette works without them, so a failure here is never shown. */
  docs: Loaded<DocHit>;
  people: Loaded<PersonHit>;
  emails: Loaded<EmailHit>;
}
