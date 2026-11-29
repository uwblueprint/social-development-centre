import { CommunitySurveyPage } from "@/features/community-survey/components/CommunitySurveyPage";
import { parseSurveyView } from "@/features/community-survey/url";

/** While the survey loads: the page itself (header, tabs, filters) with its own placeholders, so nothing moves. */
export default function Loading() {
  return <CommunitySurveyPage view={parseSurveyView({})} tags={[]} latestVersion={1} loading />;
}
