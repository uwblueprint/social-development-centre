/* Demo data for the Admins screen. No backend: everything lives in memory. */

import { DEMO_ADMINS, DEMO_ME } from "@/lib/demo/world";
import { usableEmail } from "@/lib/email";

export interface Admin {
  id: string;
  name: string;
  email: string;
  /** False until they open their sign-in link for the first time. */
  signedIn: boolean;
}

/** The signed-in admin in this demo. */
export const ME = DEMO_ME;

/** The demo world's admins (src/lib/demo/world.ts): the same people Settings sends alerts to. Sarah Ranco is also a member. */
export const SEED_ADMINS: Admin[] = DEMO_ADMINS.map((a) => ({ ...a }));

export function isEmail(v: string) {
  return usableEmail(v) !== null;
}
