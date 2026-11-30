import type { Metadata } from "next";

export const metadata: Metadata = { title: "Join · SDC" };

/** The join page and its thank-you page. Open to anyone: no sign-in, no navigation. */
export default function JoinLayout({ children }: LayoutProps<"/join">) {
  return children;
}
