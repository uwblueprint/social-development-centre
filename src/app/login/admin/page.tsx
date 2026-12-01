import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignIn } from "@/features/auth/SignIn";
import { NO_BACKEND } from "@/lib/demoData";

export const metadata: Metadata = { title: "Admin sign in" };

export default async function AdminSignInPage({ searchParams }: PageProps<"/login/admin">) {
  // The keyless demo has no accounts: there is nothing to sign in to, so go straight to the portal.
  if (NO_BACKEND) redirect("/admin");
  const { error, next, reason } = await searchParams;
  return (
    <SignIn
      portal="admin"
      linkError={typeof error === "string" ? error : undefined}
      reason={typeof reason === "string" ? reason : undefined}
      next={typeof next === "string" ? next : undefined}
    />
  );
}
