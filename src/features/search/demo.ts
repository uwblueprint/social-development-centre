import { CAST, DEMO_EMAILS as WORLD_EMAILS, nameOf } from "@/lib/demo/world";
import type { EmailHit, PersonHit } from "./types";

/** Demo data for running locally without Supabase: the demo world's people and automatic emails (src/lib/demo/world.ts). */
export const DEMO_PEOPLE: PersonHit[] = CAST.map((p) => ({ id: p.id, name: nameOf(p), email: p.email }));

/** Automatic emails that aren't in the trash, by the id Automatic emails opens them with. */
export const DEMO_EMAILS: EmailHit[] = WORLD_EMAILS.filter((e) => e.state !== "trash").map((e) => ({ id: e.id, name: e.name }));
