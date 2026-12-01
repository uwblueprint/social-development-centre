import type { Metadata } from "next";
import { EmailCarousel, type Show } from "./EmailCarousel";

export const metadata: Metadata = { title: "Emails" };

/** Every email the platform sends, could send or shouldn't, on demo data. `?email=` and `?show=` open any view. */
export default async function EmailsPrototype({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { email, show } = await searchParams;
  const initialShow: Show =
    show === "members" || show === "admins" ? show : "all";
  return (
    <EmailCarousel
      initialId={typeof email === "string" ? email : undefined}
      initialShow={initialShow}
    />
  );
}
