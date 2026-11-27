import { JoinStep } from "@/features/join/JoinStep";
import { JoinNextSteps } from "@/features/join-page/JoinContent";
import { getJoinPage } from "@/features/join-page/queries";

/**
 * The end of the join steps; reaching it counts a join for the signup link the visit started from.
 * "What happens next" is the join page's content; with no steps it's left out.
 */
export default async function JoinThankYou({ searchParams }: PageProps<"/join/thank-you">) {
  const { source, visit } = await searchParams;
  const { content } = await getJoinPage();
  return (
    <JoinStep title="Thank you!" source={source} visit={visit} record="join">
      <JoinNextSteps steps={content.steps} />
    </JoinStep>
  );
}
