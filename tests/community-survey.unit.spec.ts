import { expect, test } from "@playwright/test";
import { renderDelivery, type Delivery, type Doc } from "@/features/automatic-emails/render";
import { otherIsBlank, toDraft, toValue } from "@/features/community-survey/components/QuestionInput";
import {
  changeType,
  duplicateQuestion,
  flaggedQuestion,
  healthText,
  listNames,
  newChoice,
  newQuestion,
  publishImpact,
  quoted,
  sameQuestions,
  shortDate,
  toPublish,
  TYPE_OPTIONS,
  typeLabel,
  typePhrase,
  validate,
} from "@/features/community-survey/components/editorState";
import {
  MIN_GROUP,
  OTHER_CHOICE_ID,
  breakingChanges,
  isChoiceType,
  rate,
  type Question,
  type SurveyVersion,
} from "@/features/community-survey/model";
import { insightFilters, isFiltered, normaliseView, parseSurveyView, supportedView, surveyHref, surveySearch } from "@/features/community-survey/view";
import { formatCount, percent } from "@/features/community-survey/components/charts";
import { rankedOrder } from "@/features/community-survey/components/responseText";
import { VARIABLES } from "@/features/email-editor/variables";
import { fillDoc, docToPlainText, textToDoc } from "@/app/admin/outbox/_emailDoc";

/**
 * The community survey's pure logic, no browser and no database: the view in the address bar, the editor's
 * rules, the model helpers, and the survey link chip in sent emails. Screens are in community-survey.spec.ts.
 */

const params = (query: string) => new URLSearchParams(query);

/* ---------- view.ts ---------- */

test.describe("view: parse and serialize", () => {
  test("an empty address is the default view, and the default view has an empty address", () => {
    const view = parseSurveyView(params(""));
    expect(view).toEqual({
      tab: "answers",
      period: "all",
      version: null,
      tags: [],
      tagMode: "any",
      notTags: [],
      joined: { op: "between", from: "", to: "" },
      membership: ["subscribed"],
      interests: [],
      ways: [],
      location: [],
      availability: [],
      status: null,
      question: null,
      choice: null,
      leftAt: null,
      nth: null,
      page: 1,
      response: null,
    });
    expect(surveySearch(view)).toBe("");
  });

  test("defaults are left out even when they are written explicitly", () => {
    expect(surveySearch(parseSurveyView(params("tab=answers&period=all&page=1")))).toBe("");
  });

  test("every param survives a round trip on the responses tab", () => {
    const query =
      "tab=responses&period=90d&version=2&tags=volunteer,board&tagMode=all&notTags=x&joined=between:2026-01-01:2026-03-31&membership=subscribed,cancelled&interests=housing&ways=events,other&location=kitchener&availability=quick&status=unfinished&question=q1&choice=c1&leftAt=q2&nth=3&page=4&response=r9";
    const view = parseSurveyView(params(query));
    expect(view).toMatchObject({
      tab: "responses",
      period: "90d",
      version: 2,
      tags: ["volunteer", "board"],
      tagMode: "all",
      notTags: ["x"],
      joined: { op: "between", from: "2026-01-01", to: "2026-03-31" },
      membership: ["subscribed", "cancelled"],
      interests: ["housing"],
      ways: ["events", "other"],
      location: ["kitchener"],
      availability: ["quick"],
      status: "unfinished",
      question: "q1",
      choice: "c1",
      leftAt: "q2",
      nth: 3,
      page: 4,
      response: "r9",
    });
    expect(parseSurveyView(params(surveySearch(view)))).toEqual(view);
    expect(new Set(surveySearch(view).split("&").map((p) => p.split("=")[0]))).toEqual(
      new Set(["tab", "period", "version", "tags", "tagMode", "notTags", "joined", "membership", "interests", "ways", "location", "availability", "status", "question", "choice", "leftAt", "nth", "page", "response"]),
    );
  });

  test("the filters every tab shares round-trip on the other tabs", () => {
    for (const tab of ["sends", "questions", "answers"] as const) {
      const search = surveySearch({ ...parseSurveyView(params("")), tab, period: "30d", version: 3, tags: ["board"] });
      const view = parseSurveyView(params(search));
      expect(view).toMatchObject({ tab, period: "30d", version: 3, tags: ["board"] });
    }
  });

  test("junk params fall back to their defaults without throwing", () => {
    const view = parseSurveyView(
      params("tab=nope&period=forever&version=abc&nth=0&page=-2&status=maybe&tags=&tagMode=some&joined=soon:2026-01-01&membership=nope&interests=nope&response="),
    );
    expect(view).toEqual(parseSurveyView(params("")));
    for (const bad of ["0", "-1", "1.5", "abc", "1e3x", " "]) {
      expect(parseSurveyView(params(`tab=responses&version=${bad}&nth=${bad}&page=${bad}`))).toMatchObject({ version: null, nth: null, page: 1 });
    }
  });

  test("a plain object (the server route's searchParams) reads like URLSearchParams, first of a repeated key", () => {
    const view = parseSurveyView({ tab: ["sends", "responses"], period: "12m", version: "2", missing: undefined });
    expect(view).toMatchObject({ tab: "sends", period: "12m", version: 2 });
  });

  test("drill-down params are dropped off the responses tab", () => {
    for (const tab of ["answers", "sends", "questions"]) {
      const view = parseSurveyView(params(`tab=${tab}&status=finished&question=q1&choice=c1&leftAt=q2&nth=2&page=3&response=r1&period=30d`));
      expect(view).toMatchObject({ status: null, question: null, choice: null, leftAt: null, nth: null, page: 1, response: null, period: "30d" });
      expect(surveySearch(view)).toBe(`${tab === "answers" ? "" : `tab=${tab}&`}period=30d`.replace(/^&/, ""));
    }
  });

  test("serializing a view with a drill-down on another tab drops it too", () => {
    const view = { ...parseSurveyView(params("tab=responses&question=q1&status=finished&page=2")), tab: "sends" as const };
    expect(surveySearch(view)).toBe("tab=sends");
  });

  test("a choice without its question means nothing", () => {
    expect(parseSurveyView(params("tab=responses&choice=c1")).choice).toBeNull();
    expect(surveySearch(parseSurveyView(params("tab=responses&choice=c1")))).toBe("tab=responses");
    expect(parseSurveyView(params("tab=responses&question=q1&choice=c1")).choice).toBe("c1");
  });

  test("the query string never has a leading question mark", () => {
    expect(surveySearch(parseSurveyView(params("tab=sends")))).toBe("tab=sends");
  });
});

test.describe("view: links", () => {
  const base = parseSurveyView(params("tab=responses&page=3&response=r1&status=finished"));

  test("changing a filter starts the list over: page 1, no response open", () => {
    for (const patch of [{ period: "30d" as const }, { version: 2 }, { tags: ["board"] }, { membership: ["cancelled" as const] }, { status: null }, { nth: 2 }, { question: "q1" }]) {
      const next = parseSurveyView(params(surveyHref(base, patch).replace(/^\?/, "")));
      expect(next.page).toBe(1);
      expect(next.response).toBeNull();
    }
  });

  test("changing the page keeps the open response and the filters; opening a response keeps the page", () => {
    expect(parseSurveyView(params(surveyHref(base, { page: 4 }).slice(1)))).toMatchObject({ page: 4, response: "r1", status: "finished" });
    expect(parseSurveyView(params(surveyHref(base, { response: "r2" }).slice(1)))).toMatchObject({ page: 3, response: "r2", status: "finished" });
    expect(parseSurveyView(params(surveyHref(base, { response: null }).slice(1)))).toMatchObject({ page: 3, response: null });
  });

  test("switching tab drops what only the responses tab has", () => {
    const href = surveyHref(base, { tab: "sends" });
    expect(href).toBe("?tab=sends");
  });

  test("a link with nothing to say is the page itself", () => {
    expect(surveyHref(parseSurveyView(params("")), {}, "/design/community-survey")).toBe("/design/community-survey");
    expect(surveyHref(parseSurveyView(params("")), {})).toBe("?");
    expect(surveyHref(parseSurveyView(params("tab=sends")), { period: "30d" }, "/x")).toBe("/x?tab=sends&period=30d");
  });

  test("insightFilters passes the first tag as the RPCs' tag; isFiltered sees every shared filter", () => {
    const view = parseSurveyView(params("tab=responses&status=finished&nth=2"));
    expect(isFiltered(view)).toBe(false);
    expect(isFiltered(parseSurveyView(params("period=30d")))).toBe(true);
    expect(isFiltered(parseSurveyView(params("version=2")))).toBe(true);
    expect(isFiltered(parseSurveyView(params("tag=board")))).toBe(true);
    expect(isFiltered(parseSurveyView(params("membership=subscribed")))).toBe(false);
    expect(isFiltered(parseSurveyView(params("location=kitchener")))).toBe(true);
    expect(insightFilters(parseSurveyView(params("period=12m&version=2&tags=x,y&tab=sends")), 3)).toMatchObject({ period: "12m", version: 2, tag: "x", tags: ["x", "y"] });
    // No version in the address means the newest one: versions ask different questions, so they never chart together.
    expect(insightFilters(parseSurveyView(params("")), 3)).toMatchObject({ version: 3 });
  });

  test("a version above the newest (an old or hand-edited link) reads as the newest, not as a filter", () => {
    const view = parseSurveyView(params("version=99"));
    expect(insightFilters(view, 3)).toMatchObject({ version: 3 });
    expect(isFiltered(normaliseView(view, 3))).toBe(false);
    // The newest named outright is the default too; an older one is a filter.
    expect(isFiltered(normaliseView(parseSurveyView(params("version=3")), 3))).toBe(false);
    expect(isFiltered(normaliseView(parseSurveyView(params("version=2")), 3))).toBe(true);
    // Before anything is published there's no version to pin.
    expect(normaliseView(parseSurveyView(params("version=1")), 0).version).toBeNull();
  });
});

test.describe("view: filters the page can apply", () => {
  test("with one tag only, an old link's other filters read as not set, and only its first tag stays", () => {
    const view = parseSurveyView(params("tab=responses&membership=unsubscribed&tags=a,b&tagMode=all&notTags=c&joined=before:2026-01-31&interests=housing&status=finished"));
    const shown = supportedView(view, "oneTag");
    expect(shown.tags).toEqual(["a"]);
    expect(shown.tagMode).toBe("any");
    expect(isFiltered(supportedView(parseSurveyView(params("membership=unsubscribed&notTags=c")), "oneTag"))).toBe(false);
    expect(shown.status).toBe("finished");
  });

  test("with every filter, the view is unchanged", () => {
    const view = parseSurveyView(params("membership=unsubscribed&tags=a,b"));
    expect(supportedView(view, "all")).toBe(view);
  });
});

/* ---------- model.ts ---------- */

test.describe("model helpers", () => {
  test("rate hides a percentage under MIN_GROUP people, and never returns NaN", () => {
    expect(MIN_GROUP).toBe(5);
    expect(rate(0, 0)).toBeNull();
    expect(rate(3, 4)).toBeNull();
    expect(rate(0, 4)).toBeNull();
    expect(rate(0, 5)).toBe(0);
    expect(rate(1, 5)).toBe(0.2);
    expect(rate(5, 5)).toBe(1);
    expect(rate(112, 140)).toBeCloseTo(0.8);
  });

  test("number helpers never show NaN or Infinity: a figure that can't be computed is a dash", () => {
    expect(percent(0.8)).toBe("80%");
    expect(percent(NaN)).toBe("—");
    expect(percent(Infinity)).toBe("—");
    expect(formatCount(1240)).toBe("1,240");
    expect(formatCount(NaN)).toBe("—");
    expect(formatCount(-Infinity)).toBe("—");
  });

  test("choice types are the three that have choices", () => {
    expect(["short_text", "long_text", "single_choice", "multi_choice", "ranking"].map((t) => isChoiceType(t as Question["type"]))).toEqual([
      false,
      false,
      true,
      true,
      true,
    ]);
  });

  const q = (id: string, choices: string[], type: Question["type"] = "single_choice"): Question => ({
    id,
    type,
    prompt: id,
    required: false,
    choices: choices.map((c) => ({ id: c, label: c.toUpperCase() })),
    allowOther: false,
  });

  test("breakingChanges lists the choices taken away from a question that was already there", () => {
    expect(breakingChanges([q("a", ["x", "y", "z"])], [q("a", ["x"])])).toEqual([
      { questionId: "a", removedChoices: [{ id: "y", label: "Y" }, { id: "z", label: "Z" }] },
    ]);
  });

  test("relabelling, adding a choice or a whole question is not breaking", () => {
    const prev = [q("a", ["x", "y"])];
    expect(breakingChanges(prev, [{ ...q("a", ["x", "y", "w"]), choices: [{ id: "x", label: "Renamed" }, { id: "y", label: "Y" }, { id: "w", label: "W" }] }])).toEqual([]);
    expect(breakingChanges(prev, [...prev, q("b", ["p"])])).toEqual([]);
  });

  test("deleting a whole question is not a choice change; a new question has no history", () => {
    expect(breakingChanges([q("a", ["x"])], [])).toEqual([]);
    expect(breakingChanges([], [q("a", ["x"])])).toEqual([]);
  });

  test("the reserved Other id is not an ordinary choice id", () => {
    expect(OTHER_CHOICE_ID).toBe("other");
  });
});

/* ---------- editorState.ts ---------- */

const choiceQ = (id: string, type: Question["type"], labels: string[], extra: Partial<Question> = {}): Question => ({
  id,
  type,
  prompt: `Question ${id}`,
  required: false,
  choices: labels.map((l, i) => ({ id: `${id}-c${i}`, label: l })),
  allowOther: false,
  ...extra,
});
const textQ = (id: string, prompt = `Question ${id}`): Question => ({ id, type: "short_text", prompt, required: false, choices: [], allowOther: false });
const versionOf = (questions: Question[], number = 1): SurveyVersion => ({ id: `v${number}`, number, publishedAt: "2026-11-04T15:00:00.000Z", intro: "Hello", questions });

test.describe("editor: making and changing questions", () => {
  test("a new question is empty, optional and of the type asked for, with a fresh id each time", () => {
    const a = newQuestion("ranking");
    const b = newQuestion("ranking");
    expect(a).toMatchObject({ type: "ranking", prompt: "", required: false, choices: [], allowOther: false });
    expect(a.id).not.toBe(b.id);
    expect(newChoice("x").label).toBe("x");
    expect(newChoice().label).toBe("");
  });

  test("duplicating mints new ids for the question and every choice, and keeps the words", () => {
    const original = choiceQ("a", "multi_choice", ["One", "Two"], { required: true, allowOther: true });
    const copy = duplicateQuestion(original);
    expect(copy.id).not.toBe(original.id);
    expect(copy.choices.map((c) => c.label)).toEqual(["One", "Two"]);
    expect(copy.choices.map((c) => c.id).filter((id) => original.choices.some((c) => c.id === id))).toEqual([]);
    expect(copy).toMatchObject({ prompt: original.prompt, required: true, allowOther: true, type: "multi_choice" });
    // Nothing shared: editing the copy never touches the original.
    copy.choices[0].label = "Changed";
    expect(original.choices[0].label).toBe("One");
  });

  test("relabelling a choice keeps its id, so old answers still point at it", () => {
    const published = versionOf([choiceQ("a", "single_choice", ["One", "Two"])]);
    const relabelled = { ...published.questions[0], choices: published.questions[0].choices.map((c, i) => (i === 0 ? { ...c, label: "Uno" } : c)) };
    expect(relabelled.choices[0].id).toBe(published.questions[0].choices[0].id);
    expect(breakingChanges(published.questions, [relabelled])).toEqual([]);
    expect(publishImpact(published, [relabelled], 0).matters).toBe(false);
  });

  test("removing a published choice retires it: publishing says so and names it", () => {
    const published = versionOf([choiceQ("a", "single_choice", ["One", "Two", "Three"])]);
    const edited = { ...published.questions[0], choices: published.questions[0].choices.slice(0, 1) };
    const impact = publishImpact(published, [edited], 0);
    expect(impact.removed).toEqual([{ prompt: "Question a", labels: ["Two", "Three"] }]);
    expect(impact.matters).toBe(true);
  });

  test("removing a choice that was never published is not worth a pause", () => {
    const published = versionOf([choiceQ("a", "single_choice", ["One", "Two"])]);
    const added = { ...published.questions[0], choices: [...published.questions[0].choices, newChoice("Three")] };
    const removedAgain = { ...added, choices: added.choices.slice(0, 2) };
    expect(publishImpact(published, [removedAgain], 0).matters).toBe(false);
  });

  test("changing a published question's type makes a new question with a new id (and new choice ids)", () => {
    const original = choiceQ("a", "single_choice", ["One", "Two"]);
    const published = versionOf([original]);
    const changed = changeType(original, "multi_choice", published, [original]);
    expect(changed.id).not.toBe("a");
    expect(changed.type).toBe("multi_choice");
    expect(changed.prompt).toBe(original.prompt);
    expect(changed.choices.map((c) => c.label)).toEqual(["One", "Two"]);
    expect(changed.choices.map((c) => c.id).filter((id) => original.choices.some((c) => c.id === id))).toEqual([]);
  });

  test("changing it back to the published type restores the old id and choices", () => {
    const original = choiceQ("a", "single_choice", ["One", "Two"], { allowOther: true });
    const published = versionOf([original]);
    const changed = changeType(original, "multi_choice", published, [original]);
    const back = changeType(changed, "single_choice", published, [changed]);
    expect(back.id).toBe("a");
    expect(back.type).toBe("single_choice");
    expect(back.choices).toEqual(original.choices);
    expect(back.allowOther).toBe(true);
    // Nothing left to publish: the draft is the published version again.
    expect(sameQuestions([back], published.questions)).toBe(true);
    expect(publishImpact(published, [back], 0).matters).toBe(false);
  });

  test("changing to a different type from the retyped question does not bring the old id back", () => {
    const original = choiceQ("a", "single_choice", ["One", "Two"]);
    const published = versionOf([original]);
    const changed = changeType(original, "multi_choice", published, [original]);
    const other = changeType(changed, "ranking", published, [changed]);
    expect(other.id).toBe(changed.id);
    expect(other.type).toBe("ranking");
  });

  test("a retyped question is reported as starting fresh when publishing", () => {
    const original = choiceQ("a", "single_choice", ["One", "Two"]);
    const published = versionOf([original]);
    const changed = changeType(original, "ranking", published, [original]);
    expect(publishImpact(published, [changed], 0)).toMatchObject({ restarted: [{ prompt: "Question a", type: "ranking" }], matters: true });
  });

  test("a choice question changed to text keeps its options out of sight until publish, which drops them; a draft-only question keeps its id", () => {
    const draftOnly = choiceQ("n", "single_choice", ["One", "Two"], { allowOther: true });
    const asText = changeType(draftOnly, "short_text", null, [draftOnly]);
    // Trying Short answer and coming back loses nothing.
    expect(asText).toMatchObject({ type: "short_text", choices: draftOnly.choices, allowOther: true, id: "n" });
    expect(changeType(asText, "single_choice", null, [asText])).toMatchObject({ type: "single_choice", choices: draftOnly.choices, allowOther: true });
    // What gets published carries no options for a text question.
    expect(toPublish([asText])[0]).toMatchObject({ choices: [], allowOther: false });
    expect(sameQuestions([asText], [{ ...asText, choices: [], allowOther: false }])).toBe(true);
    const toMulti = changeType(draftOnly, "multi_choice", null, [draftOnly]);
    expect(toMulti.id).toBe("n");
    expect(toMulti.choices).toEqual(draftOnly.choices);
    expect(toMulti.allowOther).toBe(true);
    expect(changeType(draftOnly, "single_choice", null, [draftOnly])).toBe(draftOnly);
  });

  test("the type's names for the selector and for a sentence", () => {
    expect(TYPE_OPTIONS.map((o) => o.label)).toEqual(["Short answer", "Paragraph", "Multiple choice", "Checkboxes", "Ranking"]);
    expect(typeLabel("multi_choice")).toBe("Checkboxes");
    expect(typePhrase("multi_choice")).toBe("checkboxes");
    expect(typeLabel("single_choice")).toBe("Multiple choice");
    expect(typePhrase("long_text")).toBe("paragraph");
    expect(typeLabel("ranking")).toBe("Ranking");
  });
});

test.describe("editor: validation", () => {
  test("a good draft has nothing to fix", () => {
    expect(validate([textQ("a"), choiceQ("b", "ranking", ["One", "Two"])])).toEqual([]);
    expect(validate([])).toEqual([]);
  });

  test("a blank or whitespace prompt asks to write the question", () => {
    expect(validate([textQ("a", ""), textQ("b", "   ")])).toEqual([
      { questionId: "a", field: "prompt", message: "Write the question" },
      { questionId: "b", field: "prompt", message: "Write the question" },
    ]);
  });

  test("a choice question needs 2 options", () => {
    for (const labels of [[], ["Only one"]]) {
      expect(validate([choiceQ("a", "single_choice", labels)])).toEqual([{ questionId: "a", field: "choices", message: "Add at least 2 options" }]);
    }
  });

  test("an empty option must be named or removed", () => {
    expect(validate([choiceQ("a", "multi_choice", ["One", "", "Three"])])).toEqual([
      { questionId: "a", field: "choices", message: "Name every option or remove the empty ones" },
    ]);
    expect(validate([choiceQ("a", "multi_choice", ["One", "  "])])[0].message).toBe("Name every option or remove the empty ones");
  });

  test("two options with the same words (ignoring case, spacing) say which one", () => {
    expect(validate([choiceQ("a", "ranking", ["Housing", "housing  "])])).toEqual([
      { questionId: "a", field: "choices", message: "Two options are called “housing”. Rename one" },
    ]);
    expect(validate([choiceQ("a", "ranking", ["Safe  space", "Safe space"])])).toHaveLength(1);
  });

  test("text questions never need options, and Other does not count as an option", () => {
    expect(validate([textQ("a")])).toEqual([]);
    expect(validate([choiceQ("a", "single_choice", ["One"], { allowOther: true })])[0].message).toBe("Add at least 2 options");
  });

  test("a question can have both problems and each is reported once", () => {
    const issues = validate([choiceQ("a", "single_choice", ["One"], { prompt: "" })]);
    expect(issues.map((i) => i.field)).toEqual(["prompt", "choices"]);
  });
});

test.describe("editor: words and flags", () => {
  test("health reads reached and answered, and stopped here only when someone did", () => {
    expect(healthText({ reached: 90, answered: 78, skipped: 10, leftHere: 2, medianSeconds: 14 })).toBe("90 reached · 78 answered · 2 stopped here");
    expect(healthText({ reached: 90, answered: 90, skipped: 0, leftHere: 0, medianSeconds: 6 })).toBe("90 reached · 90 answered");
  });

  test("only the one question where most people leave is flagged, and only from MIN_GROUP people", () => {
    const qs = [textQ("a"), textQ("b"), textQ("c")];
    const h = (leftHere: number) => ({ reached: 50, answered: 40, skipped: 0, leftHere, medianSeconds: 10 });
    expect(flaggedQuestion(qs, { a: h(1), b: h(29), c: h(2) })).toBe("b");
    expect(flaggedQuestion(qs, { a: h(4), b: h(4), c: h(0) })).toBeNull();
    expect(flaggedQuestion(qs, { a: h(MIN_GROUP - 1) })).toBeNull();
    expect(flaggedQuestion(qs, { a: h(MIN_GROUP) })).toBe("a");
    expect(flaggedQuestion(qs, { a: h(7), b: h(7) })).toBeNull();
    expect(flaggedQuestion(qs, {})).toBeNull();
  });

  test("quoted cuts long prompts and names an empty one", () => {
    expect(quoted("Where are you based?")).toBe("“Where are you based?”");
    expect(quoted("   ")).toBe("“Untitled question”");
    const long = quoted("x".repeat(80));
    expect([...long].length).toBe(42);
    expect(long.endsWith("…”")).toBe(true);
    expect(quoted("abcdef", 4)).toBe("“abc…”");
  });

  test("listNames shows two and counts the rest", () => {
    expect(listNames(["A"])).toBe("“A”");
    expect(listNames(["A", "B"])).toBe("“A” and “B”");
    expect(listNames(["A", "B", "C", "D"])).toBe("“A”, “B” and 2 more");
  });

  test("short dates are in SDC's time zone, so an evening in Toronto is the same day for everyone", () => {
    expect(shortDate("2026-11-04T15:00:00.000Z")).toBe("4 Nov");
    // 02:00 UTC on the 5th is still the evening of the 4th in Toronto.
    expect(shortDate("2026-11-05T02:00:00.000Z")).toBe("4 Nov");
  });

  test("sameQuestions compares by content", () => {
    expect(sameQuestions([textQ("a")], [textQ("a")])).toBe(true);
    expect(sameQuestions([textQ("a")], [textQ("a", "Other words")])).toBe(false);
  });
});

test.describe("editor: publish impact", () => {
  test("nothing published yet: no dialog", () => {
    expect(publishImpact(null, [textQ("a")], 12)).toEqual({ restarted: [], removed: [], inProgress: 12, matters: false });
  });

  test("people still answering is worth a pause, none is not", () => {
    const published = versionOf([textQ("a")]);
    expect(publishImpact(published, [textQ("a", "New words")], 0).matters).toBe(false);
    expect(publishImpact(published, [textQ("a", "New words")], 3)).toMatchObject({ inProgress: 3, matters: true });
  });
});

/* ---------- QuestionInput: what a person's control becomes ---------- */

test.describe("question input values", () => {
  const single = choiceQ("s", "single_choice", ["One", "Two"], { allowOther: true });
  const multi = choiceQ("m", "multi_choice", ["One", "Two"], { allowOther: true });
  const rank = choiceQ("r", "ranking", ["One", "Two"], { allowOther: true });

  test("text is trimmed, and blank text is a skip", () => {
    expect(toValue({ kind: "text", text: "  hello  " })).toEqual({ kind: "text", text: "hello" });
    expect(toValue({ kind: "text", text: "   " })).toBeNull();
    expect(toValue({ kind: "text", text: "" })).toBeNull();
  });

  test("one choice: nothing chosen is a skip; Other carries its trimmed text", () => {
    expect(toValue({ kind: "choice", choice: null, other: "" })).toBeNull();
    expect(toValue({ kind: "choice", choice: "s-c0", other: "ignored" })).toEqual({ kind: "choice", choice: "s-c0" });
    expect(toValue({ kind: "choice", choice: OTHER_CHOICE_ID, other: "  mine " })).toEqual({ kind: "choice", choice: "other", other: "mine" });
    expect(toValue({ kind: "choice", choice: OTHER_CHOICE_ID, other: " " })).toEqual({ kind: "choice", choice: "other" });
  });

  test("several choices: Other text only counts when Other is ticked", () => {
    expect(toValue({ kind: "choices", choices: [], other: "stale" })).toBeNull();
    expect(toValue({ kind: "choices", choices: ["m-c0"], other: "stale" })).toEqual({ kind: "choices", choices: ["m-c0"] });
    expect(toValue({ kind: "choices", choices: ["m-c0", "other"], other: " hi " })).toEqual({ kind: "choices", choices: ["m-c0", "other"], other: "hi" });
    expect(toValue({ kind: "choices", choices: ["other"], other: "" })).toEqual({ kind: "choices", choices: ["other"] });
  });

  test("Other chosen with nothing typed is caught before saving", () => {
    expect(otherIsBlank({ kind: "choice", choice: OTHER_CHOICE_ID, other: "  " })).toBe(true);
    expect(otherIsBlank({ kind: "choice", choice: OTHER_CHOICE_ID, other: "mine" })).toBe(false);
    expect(otherIsBlank({ kind: "choice", choice: "s-c0", other: "" })).toBe(false);
    expect(otherIsBlank({ kind: "choice", choice: null, other: "" })).toBe(false);
    expect(otherIsBlank({ kind: "choices", choices: ["m-c0", "other"], other: "" })).toBe(true);
    expect(otherIsBlank({ kind: "choices", choices: ["m-c0", "other"], other: "hi" })).toBe(false);
    expect(otherIsBlank({ kind: "choices", choices: ["m-c0"], other: "" })).toBe(false);
    expect(otherIsBlank({ kind: "rank", ranked: ["a"], other: "" })).toBe(false);
    expect(otherIsBlank({ kind: "text", text: "" })).toBe(false);
  });

  test("a ranking with a typed topic ranks Other last, and comes back without it in the list", () => {
    const saved = toValue({ kind: "rank", ranked: ["b", "a"], other: "  Transit  " });
    expect(saved).toEqual({ kind: "rank", ranked: ["b", "a", "other"], other: "Transit" });
    expect(toDraft(rank, saved)).toEqual({ kind: "rank", ranked: ["b", "a"], other: "Transit" });
    expect(toValue(toDraft(rank, saved))).toEqual(saved);
    expect(toValue({ kind: "rank", ranked: ["b", "a"], other: "   " })).toEqual({ kind: "rank", ranked: ["b", "a"] });
  });

  test("a ranking nobody touched is a skip; a ranking keeps its order", () => {
    expect(toValue({ kind: "rank", ranked: null, other: "" })).toBeNull();
    expect(toValue({ kind: "rank", ranked: [], other: "" })).toBeNull();
    expect(toValue({ kind: "rank", ranked: ["r-c1", "r-c0"], other: "" })).toEqual({ kind: "rank", ranked: ["r-c1", "r-c0"] });
    expect(toValue({ kind: "rank", ranked: ["r-c1"], other: " x " })).toEqual({ kind: "rank", ranked: ["r-c1", "other"], other: "x" });
  });

  test("an answer already given becomes the control's starting point, and no answer an empty one", () => {
    expect(toDraft(single, null)).toEqual({ kind: "choice", choice: null, other: "" });
    expect(toDraft(multi, undefined)).toEqual({ kind: "choices", choices: [], other: "" });
    expect(toDraft(rank, null)).toEqual({ kind: "rank", ranked: null, other: "" });
    expect(toDraft(textQ("t"), null)).toEqual({ kind: "text", text: "" });
    expect(toDraft({ ...textQ("t"), type: "long_text" }, { kind: "text", text: "hi" })).toEqual({ kind: "text", text: "hi" });
    expect(toDraft(single, { kind: "choice", choice: "other", other: "mine" })).toEqual({ kind: "choice", choice: "other", other: "mine" });
  });

  test("a value of the wrong kind for the question is ignored rather than crashing", () => {
    expect(toDraft(single, { kind: "text", text: "x" })).toEqual({ kind: "choice", choice: null, other: "" });
    expect(toDraft(textQ("t"), { kind: "choice", choice: "x" })).toEqual({ kind: "text", text: "" });
  });

  test("draft to value to draft is stable", () => {
    const draft = { kind: "choices" as const, choices: ["m-c0", "other"], other: "hi" };
    expect(toDraft(multi, toValue(draft))).toEqual(draft);
    const ranked = { kind: "rank" as const, ranked: ["r-c1", "r-c0"], other: "" };
    expect(toDraft(rank, toValue(ranked))).toEqual(ranked);
  });
});

/* ---------- The survey link chip in sent emails ---------- */

const ORIGIN = "https://potluck.test";
const chip = (id: string): Doc => ({ type: "personalizedText", attrs: { id } });
const para = (...content: Doc[]): Doc => ({ type: "paragraph", content });
const words = (text: string): Doc => ({ type: "text", text });

function delivery(body: Doc[], fields: Record<string, string>, extra: Partial<Delivery> = {}): Delivery {
  return {
    send_id: "s1",
    to_email: "maya@example.com",
    subject: "Hello",
    subject_doc: { type: "doc", content: [para(words("Hello"))] },
    body: { type: "doc", content: body },
    fields,
    unsubscribe_token: "unsub-1",
    ...extra,
  };
}

test.describe("response view: ranking order", () => {
  test("Other keeps its place in the ranking, wherever it was stored", () => {
    expect(rankedOrder({ ranked: ["climate", OTHER_CHOICE_ID, "housing"], other: "Transit" })).toEqual(["climate", OTHER_CHOICE_ID, "housing"]);
    expect(rankedOrder({ ranked: ["climate", "housing", OTHER_CHOICE_ID], other: "Transit" })).toEqual(["climate", "housing", OTHER_CHOICE_ID]);
    expect(rankedOrder({ ranked: [OTHER_CHOICE_ID, "climate"] })).toEqual([OTHER_CHOICE_ID, "climate"]);
  });

  test("Other text without Other in the ranking goes last; no text and no Other adds nothing", () => {
    expect(rankedOrder({ ranked: ["climate", "housing"], other: "Transit" })).toEqual(["climate", "housing", OTHER_CHOICE_ID]);
    expect(rankedOrder({ ranked: ["climate", "housing"] })).toEqual(["climate", "housing"]);
  });
});

test.describe("email: the Community survey link chip", () => {
  test("is a link variable, listed with the member's details", () => {
    const v = VARIABLES.find((x) => x.id === "community_survey_link");
    expect(v).toMatchObject({ kind: "link", label: "Community survey link", example: "Take the community survey", group: "member" });
  });

  test("renders as an anchor to /survey/<token> in HTML and as 'words: address' in plain text", () => {
    const mail = renderDelivery(delivery([para(words("Hi "), chip("first_name"), words(". "), chip("community_survey_link"))], { first_name: "Maya", community_survey_link: "tok123" }), ORIGIN, {});
    expect(mail.html).toContain(`<a href="${ORIGIN}/survey/tok123" style="color:#1a5fb4">Take the community survey</a>`);
    expect(mail.text).toContain(`Hi Maya. Take the community survey: ${ORIGIN}/survey/tok123`);
  });

  test("the token is encoded, so it can't break out of the address or the attribute", () => {
    const token = `a/b c"><script>alert(1)</script>`;
    const mail = renderDelivery(delivery([para(chip("community_survey_link"))], { community_survey_link: token }), ORIGIN, {});
    expect(mail.html).not.toContain("<script>");
    expect(mail.html).toContain(`${ORIGIN}/survey/${encodeURIComponent(token)}`);
    expect(new URL(mail.html.match(/href="([^"]+\/survey\/[^"]+)"/)![1]).origin).toBe(ORIGIN);
  });

  test("is left out, with nothing else of it, when the person has no invite", () => {
    for (const fields of <Record<string, string>[]>[{ first_name: "Maya" }, { first_name: "Maya", community_survey_link: "" }, { first_name: "Maya", community_survey_link: "   " }]) {
      const mail = renderDelivery(delivery([para(words("Hi "), chip("first_name"), words(" "), chip("community_survey_link"))], fields), ORIGIN, {});
      expect(mail.html).not.toContain("/survey/");
      expect(mail.html).not.toContain("Take the community survey");
      expect(mail.text).not.toContain("/survey/");
      expect(mail.text).not.toContain("Take the community survey");
      expect(mail.text).toContain("Hi Maya");
    }
  });

  test("two chips make two links, each its own", () => {
    const mail = renderDelivery(delivery([para(chip("community_survey_link")), para(chip("community_survey_link"))], { community_survey_link: "t1" }), ORIGIN, {});
    expect(mail.html.match(/\/survey\/t1/g)).toHaveLength(2);
  });

  test("in the subject it is words and address in plain text, or nothing without an invite", () => {
    const withToken = renderDelivery(delivery([para(words("x"))], { community_survey_link: "t1" }, { subject_doc: { type: "doc", content: [para(words("Quick one "), chip("community_survey_link"))] } }), ORIGIN, {});
    expect(withToken.subject).toBe(`Quick one Take the community survey: ${ORIGIN}/survey/t1`);
    const without = renderDelivery(delivery([para(words("x"))], {}, { subject_doc: { type: "doc" }, subject: "Hi [First name] [Community survey link]", fields: { first_name: "Maya" } }), ORIGIN, {});
    expect(without.subject.trim()).toBe("Hi Maya");
    expect(without.subject).not.toContain("[");
  });

  test("other chips are unchanged: filled, escaped, with their fallback", () => {
    const mail = renderDelivery(
      delivery([para(words("Hi "), chip("first_name"), words(" / "), chip("last_name"), words(" / "), chip("full_name"))], { first_name: "<b>Maya</b> & co", last_name: "  " }),
      ORIGIN,
      { last_name: "Chen" },
    );
    expect(mail.html).toContain("&lt;b&gt;Maya&lt;/b&gt; &amp; co");
    expect(mail.html).not.toContain("<b>Maya");
    // A saved backup text wins for an empty detail; the built-in one is used when none was saved.
    expect(mail.html).toContain("Chen");
    expect(mail.html).toContain("friend");
    expect(mail.html).not.toContain("/survey/");
  });

  test("the unsubscribe link is still made", () => {
    const mail = renderDelivery(delivery([para(chip("community_survey_link"))], { community_survey_link: "t" }), ORIGIN, {});
    expect(mail.unsubscribeUrl).toBe(`${ORIGIN}/unsubscribe/unsub-1`);
  });
});

test.describe("email: filling a document for a person keeps the link chip", () => {
  const doc = textToDoc("Hi [First name],\nPlease [Community survey link]\n[Last name]");

  test("a label in a template becomes the link chip", () => {
    expect(JSON.stringify(doc)).toContain('"id":"community_survey_link"');
    expect(docToPlainText(doc)).toContain("[Community survey link]");
  });

  test("fillDoc fills other chips with text, drops empty ones, and leaves the link chip as a chip", () => {
    const filled = fillDoc(doc, (id) => (id === "first_name" ? "Maya" : ""));
    const flat = JSON.stringify(filled);
    expect(flat).toContain('"text":"Maya"');
    expect(flat).not.toContain('"id":"first_name"');
    expect(flat).not.toContain('"id":"last_name"');
    expect(flat).toContain('"id":"community_survey_link"');
  });

  test("the link chip is never offered to resolve, so no resolver can turn it into text", () => {
    const asked: string[] = [];
    fillDoc(doc, (id) => {
      asked.push(id);
      return "x";
    });
    expect(asked).not.toContain("community_survey_link");
    expect(asked).toEqual(expect.arrayContaining(["first_name", "last_name"]));
  });

  test("nested content (lists, quotes) is filled the same way", () => {
    const nested = { type: "doc", content: [{ type: "bulletList", content: [{ type: "listItem", content: [para(chip("first_name"), chip("community_survey_link"))] }] }] };
    const flat = JSON.stringify(fillDoc(nested, () => "Maya"));
    expect(flat).toContain('"text":"Maya"');
    expect(flat).toContain('"id":"community_survey_link"');
  });
});
