/**
 * The Community survey's view state in the address bar. Parsing and links are in view.ts (plain functions,
 * fine on the server); the hook that changes the view is in useSurveyView.ts (browser only).
 * Import everything from here.
 */
export * from "./view";
export { useSurveyView } from "./useSurveyView";
