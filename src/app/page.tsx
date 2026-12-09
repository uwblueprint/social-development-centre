import { redirect } from "next/navigation";
import { getSignedInPerson } from "@/features/auth/session";
import { NO_BACKEND } from "@/lib/demoData";

export default async function Home() {
  if (NO_BACKEND) redirect("/admin");
  if ((await getSignedInPerson())?.isAdmin) redirect("/admin");
  redirect("/join");
}
