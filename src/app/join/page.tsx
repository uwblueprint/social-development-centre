import { JoinStep } from "@/features/join/JoinStep";
import { JoinBenefits, JoinLede } from "@/features/join-page/JoinContent";
import { getJoinPage } from "@/features/join-page/queries";

/**
 * Where every signup link lands (`/join?source=<slug>`); opening it counts a click for that link. Each
 * load starts a new visit id, so a reload counts another click (docs/backend/signup-links.md).
 * The heading, subheading and benefits are the join page's content (Signup links › Join page), today's
 * copy until something is published.
 */
export default async function JoinWelcome({ searchParams }: PageProps<"/join">) {
  const { source } = await searchParams;
  const { content } = await getJoinPage();
  return (
    <JoinStep title={content.heading} next="/join/details" source={source} visit={crypto.randomUUID()} record="click">
      <JoinLede>{content.subheading}</JoinLede>
      <JoinBenefits benefits={content.benefits} />
    </JoinStep>
  );
}
