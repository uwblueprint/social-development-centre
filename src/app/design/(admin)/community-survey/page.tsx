import type { Metadata } from "next";
import { DemoSurvey } from "./DemoSurvey";

export const metadata: Metadata = { title: "Community survey" };

export default function CommunitySurveyDesign() {
  return <DemoSurvey />;
}
