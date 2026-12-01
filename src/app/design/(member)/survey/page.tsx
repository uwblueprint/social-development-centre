import type { Metadata } from "next";
import "@fontsource/coming-soon/400.css";
import "@fontsource-variable/nunito/wght.css";
import { SurveyDesign } from "./SurveyDesign";

export const metadata: Metadata = { title: "Community survey" };

/** The public survey on demo data. Every other state is in the State lab (bottom left), stored as ?lab=... */
export default function SurveyDesignPage() {
  return <SurveyDesign />;
}
