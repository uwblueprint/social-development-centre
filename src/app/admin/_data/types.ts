/** One key per sidebar section (the route under /admin). */
export type AdminSection = "members" | "tags" | "outbox" | "automatic-emails" | "signup-links" | "join-page" | "payments" | "community-survey" | "admins" | "settings";

export interface AdminUser {
  name: string;
  email: string;
}
