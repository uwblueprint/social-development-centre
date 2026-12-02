import { adminEmailHtml, buttonHtml, headingHtml, paragraphHtml } from "@/features/automatic-emails/adminEmail";
import { ADMIN_FROM_NAME, type OutgoingEmail } from "@/features/automatic-emails/sender";

/** Who added them. A person with no name on file is named by their email address. */
export interface Adder {
  email: string;
  firstName: string | null;
  fullName: string | null;
}

/** "You're now a Potluck admin", in the words of docs/backend/system-emails.md, section 2. */
export function renderAdminInvite(to: string, adder: Adder, origin: string): OutgoingEmail {
  const oneLine = (value: string | null) => value?.replace(/\s+/g, " ").trim() ?? "";
  const fullName = oneLine(adder.fullName) || adder.email;
  const firstName = oneLine(adder.firstName) || fullName;
  const signIn = new URL("/login/admin", origin).toString();
  const heading = "You're now a Potluck admin";
  const added = `${fullName} added you to Potluck, where SDC manages members, emails and payments.`;
  const how = "Sign in with this email address. We'll send you a link each time, so there's no password to remember.";
  const button = "Sign in to Potluck";
  return {
    to,
    fromName: ADMIN_FROM_NAME,
    subject: `${firstName} added you to Potluck`,
    text: `${heading}\n\n${added}\n\n${how}\n\n${button}: ${signIn}\n`,
    html: adminEmailHtml(headingHtml(heading) + paragraphHtml(added) + paragraphHtml(how) + buttonHtml(signIn, button)),
  };
}
