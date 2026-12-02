import type { Metadata } from "next";
import { unstable_rethrow } from "next/navigation";
import "@fontsource/coming-soon/400.css";
import "@fontsource-variable/nunito/wght.css";
import { SurveyForm } from "@/features/community-survey/components/SurveyForm";
import { SurveyMessage } from "@/features/community-survey/components/SurveyShell";
import { surveyCopy } from "@/features/community-survey/components/surveyCopy";
import { finishSurvey, openInvite, saveAnswer, viewQuestion } from "@/features/community-survey/public";

export const metadata: Metadata = { title: `${surveyCopy.title} · SDC`, robots: { index: false } };

/** A personal link from an email: `/survey/<token>`. Outside the admin shell; anyone with the link can answer, so it says as little as it can. */
export default async function SurveyPage({ params }: PageProps<"/survey/[token]">) {
  const { token } = await params;
  const invite = await openInvite(token).catch((error: unknown) => {
    unstable_rethrow(error);
    console.error("[survey] survey_open failed:", (error as { message?: string } | null)?.message ?? error);
    return null;
  });
  if (!invite) {
    return <SurveyMessage heading={surveyCopy.loadFailed.heading} body={surveyCopy.loadFailed.body} retry={surveyCopy.tryAgain} />;
  }

  switch (invite.status) {
    case "open":
      return (
        <SurveyForm
          token={token}
          firstName={invite.firstName}
          version={invite.version}
          answers={invite.answers}
          actions={{ saveAnswer, viewQuestion, finishSurvey }}
        />
      );
    case "finished":
      return <SurveyMessage heading={surveyCopy.finished.heading(invite.firstName)} body={surveyCopy.finished.body} goose={surveyCopy.done.goose} />;
    case "closed":
      return <SurveyMessage heading={surveyCopy.closed.heading} body={surveyCopy.closed.body} />;
    case "not_found":
      return <SurveyMessage heading={surveyCopy.notFound.heading} body={surveyCopy.notFound.body} />;
  }
}
