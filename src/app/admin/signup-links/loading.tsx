import { SignupLinksLoading } from "@/features/signup-links/SignupLinksLoading";

/** While Signup links load: its own header and table, so nothing moves when the links arrive. */
export default function Loading() {
  return <SignupLinksLoading />;
}
