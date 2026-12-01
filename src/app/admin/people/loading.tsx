import { PeopleLoading } from "./ListStates";

/** While People loads: its own title, search, filters and table, so nothing moves when the people arrive. */
export default function Loading() {
  return <PeopleLoading />;
}
