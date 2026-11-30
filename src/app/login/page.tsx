import { redirect } from "next/navigation";
import { portals } from "@/features/auth/portals";

/** Members don't sign in: everything they do is behind a link in an email. Only admins have a sign-in page. */
export default function LoginPage() {
  redirect(portals.admin.signInPath);
}
