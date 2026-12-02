import "server-only";
import { createClient } from "@/lib/supabase/server";
import {
  RESPONSES_PAGE_SIZE,
  type AnswersInsights,
  type EditorData,
  type InsightFilters,
  type Question,
  type ResponseDetail,
  type ResponseFilters,
  type ResponsesData,
  type SendsInsights,
} from "./model";

/*
 * The Community survey's reads for the admin pages. Each calls a security definer function that checks
 * the admin and returns the model.ts shape as JSON, with rates, averages and medians already hidden for
 * groups under MIN_GROUP (docs/backend/community-survey.md). They throw on failure so the page's error
 * state shows.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A hand-edited link can carry anything; the database only takes uuids. */
const uuidOrNull = (value: string | null | undefined) => (value && UUID.test(value) ? value : null);

function filterArgs(f: InsightFilters) {
  return { p_period: f.period, p_version: f.version, p_tag: uuidOrNull(f.tag) };
}

/** What people answer: the completion headline and each question's health, counts, ranks and text. */
export async function getAnswersInsights(f: InsightFilters): Promise<AnswersInsights> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("survey_answers_insights", filterArgs(f));
  if (error) throw error;
  return data as unknown as AnswersInsights;
}

/** When to send: the sent, opened, started, finished funnel, per send and by nth, weekday, hour and tenure. */
export async function getSendsInsights(f: InsightFilters): Promise<SendsInsights> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("survey_sends_insights", filterArgs(f));
  if (error) throw error;
  return data as unknown as SendsInsights;
}

/** The draft, the latest published version, each question's health and how many links are still open. */
export async function getEditor(): Promise<EditorData> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("survey_editor");
  if (error) throw error;
  return data as unknown as EditorData;
}

/** The newest version anyone has responded to, or null when nobody has responded to any. */
export async function newestVersionWithResponses(): Promise<number | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("survey_versions")
    .select("number, survey_responses(count)")
    .order("number", { ascending: false });
  if (error) throw error;
  return data.find((v) => (v.survey_responses[0]?.count ?? 0) > 0)?.number ?? null;
}

/** One page of responses (pages start at 1), newest activity first, and the open one when `selectedId` is set. */
export async function listResponses(f: ResponseFilters, selectedId: string | null): Promise<ResponsesData> {
  const supabase = await createClient();
  const page = Math.max(1, Math.floor(f.page) || 1);
  const selected = uuidOrNull(selectedId);
  const listPage = async (n: number) => {
    const { data, error } = await supabase.rpc("survey_responses_list", {
      ...filterArgs(f),
      p_status: f.status,
      p_question: uuidOrNull(f.question),
      p_choice: f.question ? f.choice : null,
      p_left_at: uuidOrNull(f.leftAt),
      p_nth: f.nth,
      p_limit: RESPONSES_PAGE_SIZE,
      p_offset: (n - 1) * RESPONSES_PAGE_SIZE,
    });
    if (error) throw error;
    return data as unknown as Pick<ResponsesData, "rows" | "total">;
  };
  const [first, one] = await Promise.all([
    listPage(page),
    selected ? supabase.rpc("survey_response", { p_id: selected }) : Promise.resolve({ data: null, error: null }),
  ]);
  if (one.error) throw one.error;
  // A page past the end (its last rows filtered away, or an old link) reads as the last page.
  const lastPage = Math.max(1, Math.ceil(first.total / RESPONSES_PAGE_SIZE));
  const { rows, total } = first.rows.length === 0 && first.total > 0 && page > lastPage ? await listPage(lastPage) : first;
  return { rows, total, selected: (one.data as unknown as ResponseDetail | null) ?? null };
}

/** Every response one person gave, newest first, for their panel in People. */
export async function listPersonResponses(personId: string): Promise<ResponseDetail[]> {
  if (!UUID.test(personId)) return [];
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("survey_person_responses", { p_person_id: personId });
  if (error) throw error;
  return data as unknown as ResponseDetail[];
}

/**
 * Every question ever published, in its newest wording, so a drill-down from Answers can name a question
 * that a later version dropped.
 */
export async function listAllQuestions(): Promise<Question[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("survey_versions").select("questions").order("number", { ascending: false });
  if (error) throw error;
  const seen = new Map<string, Question>();
  for (const v of data) for (const q of v.questions as unknown as Question[]) if (!seen.has(q.id)) seen.set(q.id, q);
  return [...seen.values()];
}

/** Every tag, A to Z, for the tag filter. */
export async function listSurveyTags(): Promise<{ id: string; name: string }[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("tags").select("id, name").order("name");
  if (error) throw error;
  return data;
}
