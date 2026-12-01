import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { confirmSignIn } from "@/features/auth/actions";
import { isPortal, portals } from "@/features/auth/portals";
import { Actions, Column, Heading, Screen } from "@/features/auth/SignInParts";
import { NO_BACKEND } from "@/lib/demoData";

// The address holds the link's token until the button is pressed: never send it on as a referrer.
export const metadata: Metadata = { title: "Sign in to SDC", robots: { index: false }, referrer: "no-referrer" };

/**
 * Where sign-in links land. Opening the link changes nothing: email security scanners open every link,
 * and the link only works once. The button is what signs them in (`confirmSignIn`).
 */
export default async function ConfirmSignInPage({ searchParams }: PageProps<"/auth/confirm">) {
  const params = await searchParams;
  const portal = isPortal(params.portal) ? params.portal : "member";
  const tokenHash = typeof params.token_hash === "string" ? params.token_hash : "";
  const next = typeof params.next === "string" ? params.next : null;
  // The keyless demo has no links to check, so it shows the page as it is.
  if (tokenHash.length < 20 && !NO_BACKEND) redirect(`${portals[portal].signInPath}?error=broken`);

  return (
    <Screen>
      <Column>
        <Heading emoji="👋" title="Sign in to SDC" />
        <Actions>
          <form action={confirmSignIn.bind(null, portal, tokenHash, next)} style={{ display: "contents" }}>
            <SubmitButton $size="lg">Take me to SDC</SubmitButton>
          </form>
        </Actions>
      </Column>
    </Screen>
  );
}
