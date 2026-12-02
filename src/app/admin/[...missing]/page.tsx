// Unknown admin URLs render inside the admin layout, so the signed-in sidebar stays visible (owner).
// A near-miss section name (e.g. a typo) redirects to the real section instead.
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { notFoundTitle } from "@/app/_components/NotFoundScreen";
import { closestSection } from "@/lib/closestSection";

type Props = { params: Promise<{ missing: string[] }> };

// Next applies metadata from the root not-found file only, so admin/not-found.tsx's title never reaches the tab.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return closestSection("admin", (await params).missing) ? {} : { title: notFoundTitle };
}

export default async function Missing({ params }: Props) {
  const { missing } = await params;
  const target = closestSection("admin", missing);
  if (target) redirect(target);
  notFound();
}
