import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { missingSurveyLink, renderDelivery, type Delivery } from "../src/features/automatic-emails/render";
import { parseSurveyView } from "../src/features/community-survey/view";
import { bootDb, MIGRATIONS, type Row, type TestDb } from "./db/harness";

/*
 * The Community survey's database (supabase/migrations/20261126000000_community_survey.sql) on an
 * in-memory Postgres (PGlite): every migration applied in order, Supabase's roles and auth stubbed.
 * Pure Node: no browser, no page. The database boots once for the file; each group starts from reset().
 *
 * Run: PW_PORT=3530 pnpm exec playwright test tests/community-survey.db.spec.ts
 * The config's webServer starts `pnpm dev` unless something already answers on PW_PORT (default 3000),
 * so point PW_PORT at a dev server that's already running to skip that wait.
 *
 * Not covered: two daily runs creating invites at truly the same moment. PGlite has one connection, so
 * the advisory lock can't be raced; the tests check the unique (person, survey, nth) constraint that
 * backs it instead.
 */

test.describe.configure({ mode: "serial" });

const MIGRATION = "20261126000000_community_survey.sql";

/* Version 1's fixed question ids (the intake form). */
const V1 = {
  topics: "00000000-0000-4000-8000-00000000a001",
  ways: "00000000-0000-4000-8000-00000000a002",
  location: "00000000-0000-4000-8000-00000000a003",
  time: "00000000-0000-4000-8000-00000000a004",
  hopes: "00000000-0000-4000-8000-00000000a005",
};

/* A version with one question of each type, used by most groups. */
const Q = {
  short: "b0000000-0000-4000-8000-000000000001",
  long: "b0000000-0000-4000-8000-000000000002",
  single: "b0000000-0000-4000-8000-000000000003",
  multi: "b0000000-0000-4000-8000-000000000004",
  rank: "b0000000-0000-4000-8000-000000000005",
};
const abc = [
  { id: "a", label: "Apples" },
  { id: "b", label: "Bread" },
  { id: "c", label: "Cheese" },
];
type Question = { id: string; type: string; prompt: string; required: boolean; choices: { id: string; label: string }[]; allowOther: boolean };
const FIXTURE: Question[] = [
  { id: Q.short, type: "short_text", prompt: "Your neighbourhood?", required: true, choices: [], allowOther: false },
  { id: Q.long, type: "long_text", prompt: "Anything else?", required: false, choices: [], allowOther: false },
  { id: Q.single, type: "single_choice", prompt: "Pick one", required: false, choices: abc, allowOther: true },
  { id: Q.multi, type: "multi_choice", prompt: "Pick any", required: false, choices: abc, allowOther: true },
  { id: Q.rank, type: "ranking", prompt: "Rank them", required: false, choices: abc, allowOther: true },
];

const chipBody = (text = "Tell us: ") => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }, { type: "personalizedText", attrs: { id: "community_survey_link" } }] }],
});
const plainBody = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Hello" }] }] };

let db: TestDb;
let seq = 0;
const json = (v: unknown) => JSON.stringify(v);

/* ---------- fixtures (as the table owner unless said) ---------- */

async function reset() {
  await db.asOwner();
  await db.pg.exec(`
    delete from survey_events; delete from survey_answers; delete from survey_responses; delete from survey_invites;
    delete from intake_submissions; delete from page_visits;
    delete from email_sends; delete from email_occurrences; delete from automatic_emails;
    delete from member_tags; delete from tags;
    alter table survey_versions disable trigger survey_versions_final;
    delete from survey_versions where number > 1;
    alter table survey_versions enable trigger survey_versions_final;
    delete from survey_questions q where not exists (
      select 1 from survey_versions v, jsonb_array_elements(v.questions) x where (x ->> 'id')::uuid = q.id);
    update survey_drafts set questions = (select questions from survey_versions where number = 1), based_on = 1;
  `);
}

async function person(first: string, opts: { member?: boolean; joinedAgo?: string; email?: string } = {}) {
  await db.asOwner();
  const email = opts.email ?? `${first.toLowerCase()}.${++seq}@example.org`;
  const id = await db.val<string>(`insert into people (email, first_name, last_name) values ($1, $2, 'Test') returning id`, [email, first]);
  if (opts.member !== false) {
    await db.q(`insert into memberships (person_id, joined_at, ends_at) values ($1, now() - $2::interval, current_date + 365)`, [id, opts.joinedAgo ?? "1 month"]);
  }
  return id;
}

async function automaticEmail(name: string, body: unknown = chipBody()) {
  await db.asOwner();
  return db.val<string>(`insert into automatic_emails (name, state, subject, body) values ($1, 'published', 'Hi', $2) returning id`, [name, json(body)]);
}

/** A send the daily run has taken (status sending). */
async function sending(emailId: string, personId: string, bodyOverride?: unknown) {
  await db.asOwner();
  const occ = await db.val<string>(
    `insert into email_occurrences (automatic_email_id, key, trigger, person_id, event_at, due_on)
     values ($1, gen_random_uuid()::text, 'join_any', $2, now(), current_date) returning id`,
    [emailId, personId],
  );
  return db.val<string>(
    `insert into email_sends (occurrence_id, automatic_email_id, person_id, due_on, status, body_override)
     values ($1, $2, $3, current_date, 'sending', $4) returning id`,
    [occ, emailId, personId, bodyOverride === undefined ? null : json(bodyOverride)],
  );
}

async function createInvites() {
  await db.asService();
  const made = await db.val<number>(`select create_survey_invites()`);
  await db.asOwner();
  return made;
}

/** The sender reports it sent, optionally at a given time. */
async function sent(sendId: string, at?: string) {
  await db.asService();
  await db.q(`select record_send_result($1, 'msg', null)`, [sendId]);
  await db.asOwner();
  if (at) await db.q(`update email_sends set sent_at = $2 where id = $1`, [sendId, at]);
}

async function inviteFor(sendId: string) {
  await db.asOwner();
  return (await db.one<{ id: string; token: string; nth: number | null; version_id: string }>(
    `select i.*, n.nth from survey_invites i join survey_invite_nth n on n.invite_id = i.id where i.send_id = $1`,
    [sendId],
  ))!;
}

/** A person sent the survey by email, sent and with an invite. Returns the token. */
async function invited(first: string, opts: { emailId?: string; at?: string; joinedAgo?: string } = {}) {
  const pid = await person(first, { joinedAgo: opts.joinedAgo });
  const emailId = opts.emailId ?? (await automaticEmail(`Survey ${++seq}`));
  const sid = await sending(emailId, pid);
  await createInvites();
  await sent(sid, opts.at);
  const inv = await inviteFor(sid);
  return { personId: pid, sendId: sid, token: inv.token, inviteId: inv.id, nth: inv.nth };
}

async function publish(questions: Question[]) {
  await db.asAdmin();
  await db.q(`select save_survey_draft($1::jsonb)`, [json(questions)]);
  return db.val<number>(`select publish_survey_draft()`);
}

type OpenState = {
  status: string;
  firstName?: string | null;
  version: { number: number; questions: Question[] };
  answers: { questionId: string; value: unknown; labels: Record<string, string> }[];
};

const pub = {
  /** InviteState as JSON; `version` and `answers` only when open. */
  async open(token: string) {
    await db.asAnon();
    return db.val<OpenState>(`select survey_open($1)`, [token]);
  },
  async save(token: string, questionId: string, value: unknown, ms: number | null = null) {
    await db.asAnon();
    await db.q(`select survey_save_answer($1, $2, $3::jsonb, $4)`, [token, questionId, value === null ? null : json(value), ms]);
  },
  async saveError(token: string, questionId: string, value: unknown) {
    await db.asAnon();
    return db.error(`select survey_save_answer($1, $2, $3::jsonb, null)`, [token, questionId, value === null ? null : json(value)]);
  },
  async view(token: string, questionId: string) {
    await db.asAnon();
    await db.q(`select survey_view_question($1, $2)`, [token, questionId]);
  },
  async finish(token: string) {
    await db.asAnon();
    await db.q(`select survey_finish($1)`, [token]);
  },
};

/** Moves a link's events back in time. The log refuses updates, so the trigger steps aside for the test. */
async function ageEvents(inviteId: string, interval: string) {
  await db.asOwner();
  await db.pg.exec("alter table survey_events disable trigger survey_events_final");
  await db.q(`update survey_events set at = at - $2::interval where invite_id = $1`, [inviteId, interval]);
  await db.pg.exec("alter table survey_events enable trigger survey_events_final");
}

async function admin<T = Row>(sql: string, params: unknown[] = []) {
  await db.asAdmin();
  return db.val<T>(sql, params);
}

type Health = { reached: number; answered: number; skipped: number; leftHere: number; medianSeconds: number | null };
type Insight = { question: Question; versions: number[]; health: Health; choices?: Row[]; ranks?: Row[]; texts: Row[] };
type AnswersInsights = { headline: { completionRate: number | null; previousRate: number | null; started: number; finished: number }; questions: Insight[] };
type Funnel = { sent: number; opened: number; started: number; finished: number };
type SendsInsights = { total: Funnel; sends: (Funnel & Row)[]; byNth: (Funnel & { nth: number })[]; byWeekday: (Funnel & { label: string })[]; byHour: (Funnel & { label: string })[]; byTenure: (Funnel & { label: string })[] };
type ListResult = { total: number; rows: (Row & { id: string; stoppedAt: number | null; nth: number | null })[] };

const answers = (period = "all", version: number | null = null, tag: string | null = null) =>
  admin<AnswersInsights>(`select survey_answers_insights($1, $2, $3)`, [period, version, tag]);
const sends = (period = "all", version: number | null = null, tag: string | null = null) =>
  admin<SendsInsights>(`select survey_sends_insights($1, $2, $3)`, [period, version, tag]);
const list = (f: { status?: string; question?: string; choice?: string; leftAt?: string; nth?: number; limit?: number; offset?: number; period?: string } = {}) =>
  admin<ListResult>(`select survey_responses_list($1, null, null, $2, $3, $4, $5, $6, $7, $8)`, [
    f.period ?? "all", f.status ?? null, f.question ?? null, f.choice ?? null, f.leftAt ?? null, f.nth ?? null, f.limit ?? 50, f.offset ?? 0,
  ]);
const insightFor = (ai: AnswersInsights, id: string) => ai.questions.find((x) => x.question.id === id)!;

/* ---------- boot: intake data exists before the migration runs ---------- */

const ANA_SUBMISSION = "11111111-1111-4111-8111-111111111111";
const LEGACY_SUBMISSION = "66666666-6666-4666-8666-666666666666";
const LOCATION_OTHER_SUBMISSION = "77777777-7777-4777-8777-777777777777";
const DUP_FIRST = "88888888-8888-4888-8888-888888888881";
const DUP_SECOND = "88888888-8888-4888-8888-888888888882";
const BO_SUBMISSION = "22222222-2222-4222-8222-222222222222";
let anaId: string;

test.beforeAll(async () => {
  db = await bootDb({
    pauseAt: MIGRATION,
    beforeMigration: async (d) => {
      await d.asOwner();
      anaId = await d.val<string>(`insert into people (email, first_name, last_name) values ('ana@example.org', 'Ana', 'Lee') returning id`);
      await d.q(`insert into memberships (person_id, joined_at, ends_at) values ($1, now() - interval '2 months', current_date + 300)`, [anaId]);
      await d.q(`select submit_intake($1, 'Ana', 'Lee', 'ANA@Example.org', 'sdc-members', $2::jsonb, null)`, [
        ANA_SUBMISSION,
        json({
          submittedAt: "2026-10-30T10:00:00Z",
          topics: [
            { rank: 2, topic: "Homelessness, encampments, and ending chronic homelessness" },
            { rank: 1, topic: "Housing, tenant rights, and eviction prevention" },
            { rank: 3, topic: "Other" },
            { rank: 4, topic: "A topic from older wording" },
            { rank: 5, topic: "Climate resilience, environmental justice, and community-led climate action" },
            { rank: 6, topic: "Lived expertise and community-led policy change" },
            { rank: 7, topic: "Grassroots groups, community organizing, and the Civic Hub" },
            { rank: 8, topic: "Neighbourhood connections and community-building" },
            { rank: 9, topic: "Research, policy, and social justice" },
          ],
          topicsOther: "Transit",
          ways: ["Receive invitations to occasional workshops, discussions, or community events", "Something typed"],
          waysOther: "",
          location: "Kitchener",
          timeAvailable: "I’m open to an ongoing volunteer role",
          hopes: "Meet people",
        }),
      ]);
      await d.q(`select submit_intake($1, 'Bo', 'Kim', 'bo@example.org', 'ride-for-refuage', $2::jsonb, null)`, [
        BO_SUBMISSION,
        json({ topics: [], ways: [], location: "Narnia", timeAvailable: "", hopes: "" }),
      ]);
      const attempt = "33333333-3333-4333-8333-333333333333";
      for (const [page, left, ms] of [
        ["welcome", "next", 1000], ["contact", "next", 5000], ["topics", "next", 20000], ["ways", "next", 8000],
        ["location", "next", 3000], ["time", "skip", 2000], ["hopes", "submit", 9000],
      ] as const) {
        await d.q(`select record_intake_page_visit($1, 'ana@example.org', 'sdc-members', $2, $3, $3, null, null, $4, '[]'::jsonb)`, [attempt, page, ms, left]);
      }

      // Rows from before the form checked its answers: a rank that isn't a number, a bare topic,
      // ways that isn't a list, a location that isn't text.
      await d.q(`insert into intake_submissions (submission_id, first_name, last_name, email, answers) values ($1, 'Lee', 'Old', 'legacy@example.org', $2::jsonb)`, [
        LEGACY_SUBMISSION,
        json({
          topics: [
            { rank: "first", topic: "Research, policy, and social justice" },
            { rank: 1, topic: "Housing, tenant rights, and eviction prevention" },
            "Arts-based approaches to civic and community engagement",
          ],
          ways: "not a list",
          location: 7,
        }),
      ]);
      // The first form's location Other, typed next to a picked town.
      await d.q(`insert into intake_submissions (submission_id, first_name, last_name, email, answers) values ($1, 'Lo', 'Cal', 'local@example.org', $2::jsonb)`, [
        LOCATION_OTHER_SUBMISSION,
        json({ location: "Kitchener", locationOther: "Guelph" }),
      ]);
      // Two submissions from one address three minutes apart, and one recorded form attempt between them.
      for (const [id, ago] of [[DUP_FIRST, "30 minutes"], [DUP_SECOND, "27 minutes"]]) {
        await d.q(
          `insert into intake_submissions (submission_id, first_name, last_name, email, answers, created_at) values ($1, 'Du', 'Plicate', 'dup@example.org', '{}'::jsonb, now() - $2::interval)`,
          [id, ago],
        );
      }
      await d.q(`insert into page_visits (person_id, key_id, page_key, total_ms, active_ms, left_via, "from", created_at)
                 select '99999999-9999-4999-8999-999999999999', 'dup@example.org', p, 1000, 1000, case p when 'hopes' then 'submit' else 'next' end,
                        'sdc-members', now() - interval '29 minutes'
                 from unnest(array['topics', 'ways', 'location', 'time', 'hopes']) p`);
    },
  });
});

/* ---------- intake backfill and the live trigger ---------- */

test.describe("intake backfill", () => {
  test("version 1 is the intake form and the draft starts from it", async () => {
    await db.asOwner();
    const v1 = await db.one<{ number: number; questions: Question[] }>(`select number, questions from survey_versions`);
    expect(v1!.number).toBe(1);
    expect(v1!.questions.map((q) => [q.id, q.type, q.allowOther])).toEqual([
      [V1.topics, "ranking", true], [V1.ways, "multi_choice", true], [V1.location, "single_choice", false],
      [V1.time, "single_choice", false], [V1.hopes, "long_text", false],
    ]);
    expect(v1!.questions.every((q) => !q.required)).toBe(true);
    expect(await db.val(`select based_on from survey_drafts`)).toBe(1);
  });

  test("labels map to ids, unknown labels become Other text, and the person is matched by email", async () => {
    await db.asOwner();
    const r = (await db.one<Row>(`select * from survey_responses where intake_submission_id = $1`, [ANA_SUBMISSION]))!;
    expect(r.person_id).toBe(anaId);
    expect(r.source).toBe("intake_form");
    expect(r.invite_id).toBeNull();
    expect(r.email).toBe("ana@example.org");
    const created = await db.val<Date>(`select created_at from intake_submissions where submission_id = $1`, [ANA_SUBMISSION]);
    expect((r.completed_at as Date).getTime()).toBe(created.getTime());
    expect((r.started_at as Date).getTime()).toBe(created.getTime());

    const a = Object.fromEntries(
      (await db.q<{ question_id: string; value: unknown; labels: Record<string, string> }>(`select * from survey_answers where response_id = $1`, [r.id])).map((x) => [x.question_id, x]),
    );
    expect(a[V1.topics].value).toEqual({
      kind: "rank",
      ranked: ["housing", "homelessness", "other", "climate", "lived-expertise", "grassroots", "neighbourhood", "research"],
      other: "Transit; A topic from older wording",
    });
    expect(a[V1.topics].labels).toMatchObject({ housing: "Housing, tenant rights, and eviction prevention", other: "Other" });
    expect(a[V1.ways].value).toEqual({ kind: "choices", choices: ["events", "other"], other: "Something typed" });
    expect(a[V1.location].value).toEqual({ kind: "choice", choice: "kitchener" });
    expect(a[V1.location].labels).toEqual({ kitchener: "Kitchener" });
    expect(a[V1.time].value).toEqual({ kind: "choice", choice: "ongoing" });
    expect(a[V1.hopes].value).toEqual({ kind: "text", text: "Meet people" });
  });

  test("empty answers are skips, and someone not in People keeps their typed details", async () => {
    await db.asOwner();
    const r = (await db.one<Row>(`select * from survey_responses where intake_submission_id = $1`, [BO_SUBMISSION]))!;
    expect(r.person_id).toBeNull();
    expect([r.email, r.first_name, r.last_name]).toEqual(["bo@example.org", "Bo", "Kim"]);
    const rows = await db.q<{ question_id: string; value: unknown }>(`select question_id, value from survey_answers where response_id = $1`, [r.id]);
    expect(rows).toHaveLength(5);
    expect(rows.filter((x) => x.value === null)).toHaveLength(4);
    expect(rows.find((x) => x.question_id === V1.location)!.value).toEqual({ kind: "choice", choice: "other", other: "Narnia" });
  });

  test("page visits become view, answer and skip events with the step's time", async () => {
    await db.asOwner();
    const rid = await db.val<string>(`select id from survey_responses where intake_submission_id = $1`, [ANA_SUBMISSION]);
    const events = await db.q<{ kind: string; question_id: string; ms: number | null }>(`select kind, question_id, ms from survey_events where response_id = $1`, [rid]);
    expect(events.filter((e) => e.kind === "question_viewed")).toHaveLength(5);
    expect(events).toContainEqual({ kind: "answered", question_id: V1.topics, ms: 20000 });
    expect(events).toContainEqual({ kind: "skipped", question_id: V1.time, ms: 2000 });
    expect(events.filter((e) => e.question_id === null)).toHaveLength(0);
  });

  test("a new submission is mirrored, and a retry updates the same response", async () => {
    const id = "44444444-4444-4444-8444-444444444444";
    await db.asAnon();
    await db.q(`select submit_intake($1, 'Cy', 'Do', 'ana@example.org', 'sdc-members', $2::jsonb, null)`, [id, json({ topics: [], ways: [], location: "Waterloo", timeAvailable: "", hopes: "First" })]);
    await db.asOwner();
    const first = (await db.one<Row>(`select * from survey_responses where intake_submission_id = $1`, [id]))!;
    expect(first.person_id).toBe(anaId);
    await db.asAnon();
    await db.q(`select submit_intake($1, 'Cy', 'Do', 'ana@example.org', 'sdc-members', $2::jsonb, null)`, [id, json({ topics: [], ways: [], location: "Cambridge", timeAvailable: "", hopes: "Second" })]);
    await db.asOwner();
    expect(await db.val(`select count(*)::int from survey_responses where intake_submission_id = $1`, [id])).toBe(1);
    const values = await db.q<{ question_id: string; value: unknown }>(`select question_id, value from survey_answers where response_id = $1`, [first.id]);
    expect(values.find((v) => v.question_id === V1.location)!.value).toEqual({ kind: "choice", choice: "cambridge" });
    expect(values.find((v) => v.question_id === V1.hopes)!.value).toEqual({ kind: "text", text: "Second" });
  });

  test("legacy rows that don't fit the form are mirrored as far as they can be, without stopping the migration", async () => {
    await db.asOwner();
    const rid = await db.val<string>(`select id from survey_responses where intake_submission_id = $1`, [LEGACY_SUBMISSION]);
    const a = Object.fromEntries(
      (await db.q<{ question_id: string; value: unknown }>(`select question_id, value from survey_answers where response_id = $1`, [rid])).map((x) => [x.question_id, x.value]),
    );
    expect(a[V1.topics]).toEqual({ kind: "rank", ranked: ["research", "housing", "arts"] });
    expect(a[V1.ways]).toBeNull();
    expect(a[V1.location]).toEqual({ kind: "choice", choice: "other", other: "7" });
    expect(await db.val(`select count(*)::int from survey_responses where source = 'intake_form'`)).toBe(
      await db.val(`select count(*)::int from intake_submissions`),
    );
  });

  test("the first form's location Other text wins over the picked town", async () => {
    await db.asOwner();
    const value = await db.val(
      `select a.value from survey_answers a join survey_responses r on r.id = a.response_id where r.intake_submission_id = $1 and a.question_id = $2`,
      [LOCATION_OTHER_SUBMISSION, V1.location],
    );
    expect(value).toEqual({ kind: "choice", choice: "other", other: "Guelph" });
  });

  test("a form attempt's timing goes to one submission only, the closest", async () => {
    await db.asOwner();
    const views = async (id: string) =>
      db.val<number>(
        `select count(*)::int from survey_events e join survey_responses r on r.id = e.response_id where r.intake_submission_id = $1 and e.kind = 'question_viewed'`,
        [id],
      );
    expect(await views(DUP_FIRST)).toBe(5);
    expect(await views(DUP_SECOND)).toBe(0);
  });

  test("a failure while mirroring never blocks the submission", async () => {
    const id = "55555555-5555-4555-8555-555555555555";
    await db.asOwner();
    await db.pg.exec(`alter table survey_responses add constraint block_intake check (source <> 'intake_form') not valid`);
    try {
      await db.asAnon();
      await db.q(`select submit_intake($1, 'Di', 'Ex', 'di@example.org', 'sdc-members', '{"topics": []}'::jsonb, null)`, [id]);
      await db.asOwner();
      expect(await db.val(`select count(*)::int from intake_submissions where submission_id = $1`, [id])).toBe(1);
      expect(await db.val(`select count(*)::int from survey_responses where intake_submission_id = $1`, [id])).toBe(0);
    } finally {
      await db.asOwner();
      await db.pg.exec(`alter table survey_responses drop constraint block_intake`);
    }
  });
});

/* ---------- the draft ---------- */

test.describe("draft", () => {
  test.beforeAll(reset);
  const save = async (questions: unknown) => {
    await db.asAdmin();
    return db.error(`select save_survey_draft($1::jsonb)`, [json(questions)]);
  };
  const ok = (over: Partial<Question> = {}): Question => ({ ...FIXTURE[2], id: "c0000000-0000-4000-8000-000000000001", ...over });

  test("rejects an unknown type", async () => {
    expect(await save([ok({ type: "date" })])).toMatch(/unknown type/);
  });
  test("rejects an empty or missing prompt", async () => {
    expect(await save([ok({ prompt: "   " })])).toMatch(/prompt/);
    expect(await save([{ ...ok(), prompt: undefined }])).toMatch(/prompt/);
    expect(await save([ok({ prompt: "x".repeat(501) })])).toMatch(/prompt/);
  });
  test("rejects a choice question with fewer than two choices", async () => {
    expect(await save([ok({ choices: [abc[0]] })])).toMatch(/between 2 and 50 choices/);
    expect(await save([ok({ choices: [] })])).toMatch(/between 2 and 50 choices/);
  });
  test("rejects duplicate question ids and duplicate choice ids", async () => {
    expect(await save([ok(), ok()])).toMatch(/unique/);
    expect(await save([ok({ choices: [abc[0], abc[0]] })])).toMatch(/unique id/);
  });
  test("rejects the reserved choice id other, and blank choices", async () => {
    expect(await save([ok({ choices: [{ id: "other", label: "Other" }, abc[1]] })])).toMatch(/choice/);
    expect(await save([ok({ choices: [{ id: "a", label: " " }, abc[1]] })])).toMatch(/choice/);
  });
  test("rejects choices or Other on a text question", async () => {
    expect(await save([{ ...FIXTURE[0], choices: abc }])).toMatch(/can't have choices/);
    expect(await save([{ ...FIXTURE[0], allowOther: true }])).toMatch(/can't have choices/);
  });
  test("rejects a non-uuid id and a non-list", async () => {
    expect(await save([ok({ id: "q1" })])).toMatch(/not a uuid/);
    expect(await save({ questions: [] })).toMatch(/must be a list/);
  });
  test("rejects a published question id with a different type", async () => {
    await db.asOwner();
    const v1 = await db.val<Question[]>(`select questions from survey_versions where number = 1`);
    expect(await save([{ ...v1[0], type: "multi_choice" }])).toMatch(/new type needs a new question/);
  });
  test("a question that was never published can change type", async () => {
    await db.asAdmin();
    await db.q(`select save_survey_draft($1::jsonb)`, [json([ok({ type: "multi_choice" })])]);
    await db.q(`select save_survey_draft($1::jsonb)`, [json([ok({ type: "ranking" })])]);
    await db.asOwner();
    expect(await db.val(`select type from survey_questions where id = $1`, [ok().id])).toBe("ranking");
  });
  test("saves only the model's fields, trimmed, and returns the time", async () => {
    await db.asAdmin();
    const at = await db.val<Date>(`select save_survey_draft($1::jsonb)`, [json([{ ...ok({ prompt: "  Pick  " }), extra: true, choices: [{ id: "a", label: " A ", x: 1 }, abc[1]] }])]);
    expect(at).toBeInstanceOf(Date);
    const draft = await db.val<Question[]>(`select questions from survey_drafts`);
    expect(draft).toEqual([{ ...ok({ prompt: "Pick" }), choices: [{ id: "a", label: "A" }, abc[1]] }]);
  });
  test("question ids are stored in one form, however they arrive", async () => {
    await db.asAdmin();
    await db.q(`select save_survey_draft($1::jsonb)`, [
      json([ok({ id: "{C0000000-0000-4000-8000-0000000000AA}" }), ok({ id: "c00000000000400080000000000000bb" })]),
    ]);
    const draft = await db.val<Question[]>(`select questions from survey_drafts`);
    expect(draft.map((q) => q.id)).toEqual(["c0000000-0000-4000-8000-0000000000aa", "c0000000-0000-4000-8000-0000000000bb"]);
    expect(await save([ok({ id: "C0000000-0000-4000-8000-0000000000AA" }), ok({ id: "c0000000-0000-4000-8000-0000000000aa" })])).toMatch(/unique/);
  });
  test("discard goes back to the latest version", async () => {
    await db.asAdmin();
    await db.q(`select discard_survey_draft()`);
    expect(await db.val(`select jsonb_array_length(questions) from survey_drafts`)).toBe(5);
    expect(await db.val(`select based_on from survey_drafts`)).toBe(1);
  });
  test("only admins can edit", async () => {
    await db.asSignedIn();
    expect(await db.error(`select save_survey_draft('[]'::jsonb)`)).toMatch(/Only admins/);
    await db.asAnon();
    expect(await db.error(`select save_survey_draft('[]'::jsonb)`)).toMatch(/permission denied/);
  });
});

/* ---------- publishing ---------- */

test.describe("publish", () => {
  test.beforeAll(reset);

  test("refuses when nothing changed since the latest version", async () => {
    await db.asAdmin();
    expect(await db.error(`select publish_survey_draft()`)).toMatch(/Nothing has changed since version 1/);
  });
  test("refuses an empty draft", async () => {
    await db.asAdmin();
    await db.q(`select save_survey_draft('[]'::jsonb)`);
    expect(await db.error(`select publish_survey_draft()`)).toMatch(/Add a question before publishing/);
  });
  test("numbers versions 2, 3 and moves the draft along", async () => {
    expect(await publish(FIXTURE)).toBe(2);
    expect(await db.val(`select based_on from survey_drafts`)).toBe(2);
    expect(await publish(FIXTURE.slice(0, 3))).toBe(3);
    await db.asOwner();
    const v = await db.q<{ number: number; published_by: string | null }>(`select number, published_by from survey_versions order by number`);
    expect(v.map((x) => x.number)).toEqual([1, 2, 3]);
    expect(v[2].published_by).not.toBeNull();
    expect(await db.val(`select jsonb_array_length(questions) from survey_versions where number = 2`)).toBe(5);
  });
  test("a published version can't be updated or deleted, even by the owner", async () => {
    await db.asOwner();
    expect(await db.error(`update survey_versions set questions = '[]' where number = 2`)).toMatch(/never change/);
    expect(await db.error(`delete from survey_versions where number = 3`)).toMatch(/never change/);
  });
  test("admins can read versions; nobody else can publish", async () => {
    await db.asAdmin();
    expect(await db.val(`select count(*)::int from survey_versions`)).toBe(3);
    await db.asSignedIn();
    expect(await db.error(`select publish_survey_draft()`)).toMatch(/Only admins/);
  });
  test("refuses a question whose type no longer matches its saved type", async () => {
    const id = "c0000000-0000-4000-8000-0000000000cc";
    await db.asAdmin();
    await db.q(`select save_survey_draft($1::jsonb)`, [json([{ ...FIXTURE[0], id }])]);
    await db.asOwner();
    await db.q(`update survey_questions set type = 'long_text' where id = $1`, [id]);
    await db.asAdmin();
    expect(await db.error(`select publish_survey_draft()`)).toMatch(/doesn't match its saved type/);
    await db.q(`select discard_survey_draft()`);
  });
  test("deleting the admin who published keeps the version, without their name", async () => {
    const publisher = await db.asAdmin("publisher@sdc.example");
    await db.q(`select save_survey_draft($1::jsonb)`, [json(FIXTURE.slice(0, 4))]);
    const n = await db.val<number>(`select publish_survey_draft()`);
    await db.asOwner();
    const before = await db.val(`select questions from survey_versions where number = $1`, [n]);
    expect(await db.val(`select published_by from survey_versions where number = $1`, [n])).toBe(publisher);
    await db.q(`delete from people where id = $1`, [publisher]);
    expect(await db.val(`select published_by from survey_versions where number = $1`, [n])).toBeNull();
    expect(await db.val(`select questions from survey_versions where number = $1`, [n])).toEqual(before);
    expect(await db.error(`update survey_versions set published_by = null, number = 99 where number = $1`, [n])).toMatch(/never change/);
  });
});

/* ---------- invites ---------- */

test.describe("invites", () => {
  test.beforeAll(async () => {
    await reset();
    await publish(FIXTURE);
  });

  test("the chip in the template makes an invite pinned to the latest version", async () => {
    const pid = await person("Chip");
    const sid = await sending(await automaticEmail("With chip"), pid);
    expect(await createInvites()).toBe(1);
    const inv = await inviteFor(sid);
    // Not sent yet, so not counted yet.
    expect(inv.nth).toBeNull();
    expect(inv.version_id).toBe(await db.val(`select id from survey_versions where number = 2`));
    await sent(sid);
    expect((await inviteFor(sid)).nth).toBe(1);
  });
  test("an Outbox edit decides: a chip in body_override counts, and an override without one doesn't", async () => {
    const pid = await person("Override");
    const plainEmail = await automaticEmail("Plain template", plainBody);
    const withChip = await sending(plainEmail, pid, chipBody("Edited: "));
    const chipEmail = await automaticEmail("Chip template");
    const without = await sending(chipEmail, await person("Removed"), plainBody);
    await createInvites();
    expect(await db.val(`select count(*)::int from survey_invites where send_id = $1`, [withChip])).toBe(1);
    expect(await db.val(`select count(*)::int from survey_invites where send_id = $1`, [without])).toBe(0);
  });
  test("no chip, no invite, and no link field", async () => {
    const sid = await sending(await automaticEmail("Plain", plainBody), await person("Nochip"));
    await createInvites();
    expect(await db.val(`select count(*)::int from survey_invites where send_id = $1`, [sid])).toBe(0);
    await db.asService();
    const row = (await db.q<{ send_id: string; fields: Record<string, string> }>(`select * from email_deliveries()`)).find((r) => r.send_id === sid)!;
    expect(row.fields).not.toHaveProperty("community_survey_link");
  });
  test("running twice makes nothing twice", async () => {
    await sending(await automaticEmail("Twice"), await person("Twice"));
    expect(await createInvites()).toBe(1);
    expect(await createInvites()).toBe(0);
  });
  test("nth counts 1, 2, 3 per person, separately for each person", async () => {
    const a = await person("Repeat");
    const b = await person("Other");
    const email = await automaticEmail("Monthly");
    const nths: (number | null)[] = [];
    for (let i = 0; i < 3; i++) {
      const sid = await sending(email, a);
      await createInvites();
      await sent(sid);
      nths.push((await inviteFor(sid)).nth);
    }
    const sb = await sending(email, b);
    await createInvites();
    await sent(sb);
    expect(nths).toEqual([1, 2, 3]);
    expect((await inviteFor(sb)).nth).toBe(1);
  });
  test("a failed send keeps its invite and a working link, with no nth", async () => {
    const pid = await person("Failed");
    const email = await automaticEmail("Failing");
    const failed = await sending(email, pid);
    await createInvites();
    await db.q(`update email_sends set status = 'not_sent', not_sent_reason = 'failed' where id = $1`, [failed]);
    await createInvites();
    const inv = await inviteFor(failed);
    expect(inv.nth).toBeNull();
    expect((await pub.open(inv.token)).status).toBe("open");
    await pub.save(inv.token, Q.long, { kind: "text", text: "It arrived after all" });
  });
  test("nth has no gaps: a failed send in between doesn't take a number", async () => {
    const pid = await person("Gaps");
    const email = await automaticEmail("Gaps");
    const first = await sending(email, pid);
    await createInvites();
    await sent(first, "2026-11-01T15:30:00Z");
    const failed = await sending(email, pid);
    await createInvites();
    await db.q(`update email_sends set status = 'not_sent', not_sent_reason = 'failed' where id = $1`, [failed]);
    const third = await sending(email, pid);
    await createInvites();
    await sent(third, "2026-11-20T15:30:00Z");
    expect([(await inviteFor(first)).nth, (await inviteFor(failed)).nth, (await inviteFor(third)).nth]).toEqual([1, null, 2]);
    // The same numbers everywhere: the funnel, the list filter and each response.
    await pub.save((await inviteFor(third)).token, Q.long, { kind: "text", text: "Second time" });
    await pub.save((await inviteFor(failed)).token, Q.long, { kind: "text", text: "Failed one" });
    const byNth = (await sends()).byNth;
    expect(byNth.find((n) => n.nth === 2)).toMatchObject({ started: 1 });
    expect(byNth.map((n) => n.nth)).not.toContain(null);
    const second = await list({ nth: 2 });
    expect(second.rows.map((r) => r.nth)).toEqual([2]);
    const all = await list();
    expect(all.rows.find((r) => r.name === "Gaps Test" && r.nth === null)).toBeDefined();
  });
  test("a retried send keeps the same invite and token", async () => {
    const sid = await sending(await automaticEmail("Retry"), await person("Retry"));
    await createInvites();
    const before = await inviteFor(sid);
    await db.asService();
    await db.q(`select record_send_result($1, null, 'smtp timeout')`, [sid]);
    expect(await db.val(`select status from email_sends where id = $1`, [sid])).toBe("sending");
    await createInvites();
    const after = await inviteFor(sid);
    expect(after.token).toBe(before.token);
    await db.asService();
    const row = (await db.q<{ send_id: string; fields: Record<string, string> }>(`select * from email_deliveries()`)).find((r) => r.send_id === sid)!;
    expect(row.fields.community_survey_link).toBe(before.token);
  });
  test("no invite for a send with the chip: the run holds it instead of sending it without the link", async () => {
    await reset();
    await db.asOwner();
    await db.pg.exec(`alter table survey_versions disable trigger survey_versions_final; delete from survey_versions;
                      alter table survey_versions enable trigger survey_versions_final;`);
    const sid = await sending(await automaticEmail("Early", chipBody("Hi ")), await person("Early"));
    expect(await createInvites()).toBe(0);
    await db.asService();
    const row = (await db.q<Delivery & { send_id: string }>(`select * from email_deliveries()`)).find((r) => r.send_id === sid)!;
    expect(row).toBeDefined();
    expect(row.fields).not.toHaveProperty("community_survey_link");
    expect(missingSurveyLink(row)).toBe(true);
    // If it were sent anyway, the link would be left out rather than broken.
    const email = renderDelivery(row, "https://potluck.example", {});
    expect(email.html).not.toContain("/survey/");
    expect(email.text).not.toContain("community survey");
    // Put version 1 back for the groups after this one.
    await db.asOwner();
    await db.q(`insert into survey_versions (survey_id, number, questions) select id, 1, survey_intake_questions() from surveys`);
  });
});

/* ---------- the sender ---------- */

test.describe("email_deliveries and rendering", () => {
  test.beforeAll(reset);

  test("returns the token only for sends with an invite; everything else matches the previous definition", async () => {
    await db.asOwner();
    // The definition without the survey link, from 20261127000100_footer_refer_link.sql (the latest before 20261128000500_email_deliveries_survey_link.sql).
    const source = readFileSync(path.join(MIGRATIONS, "20261127000100_footer_refer_link.sql"), "utf8");
    const start = source.indexOf("create function public.email_deliveries()");
    const old = source.slice(start, source.indexOf("$$;", source.indexOf("as $$", start)) + 3).replace("public.email_deliveries()", "public.email_deliveries_before()");
    await db.pg.exec(old);

    const withLink = await sending(await automaticEmail("Survey"), await person("Linked"));
    const without = await sending(await automaticEmail("Plain", plainBody), await person("Plain"));
    await createInvites();
    const token = (await inviteFor(withLink)).token;
    await db.asOwner();
    const now = await db.q<Row & { send_id: string; fields: Record<string, string> }>(`select * from email_deliveries()`);
    const before = await db.q<Row & { send_id: string; fields: Record<string, string> }>(`select * from email_deliveries_before()`);
    expect(Object.keys(now[0])).toEqual(Object.keys(before[0]));
    expect(now.map((r) => r.send_id)).toEqual(before.map((r) => r.send_id));
    for (const row of now) {
      const old = before.find((b) => b.send_id === row.send_id)!;
      if (row.send_id === withLink) expect(row).toEqual({ ...old, fields: { ...old.fields, community_survey_link: token } });
      else expect(row).toEqual(old);
    }
    expect(now.find((r) => r.send_id === without)!.fields).not.toHaveProperty("community_survey_link");
    await db.pg.exec(`drop function public.email_deliveries_before()`);
  });

  test("the chip renders as a link to the person's survey page, in HTML and plain text", async () => {
    const sid = await sending(await automaticEmail("Render", chipBody("Please: ")), await person("Render"));
    await createInvites();
    const token = (await inviteFor(sid)).token;
    await db.asService();
    const row = (await db.q<Delivery & { send_id: string }>(`select * from email_deliveries()`)).find((r) => r.send_id === sid)!;
    const email = renderDelivery(row, "https://potluck.example", {});
    expect(email.html).toContain(`<a href="https://potluck.example/survey/${token}"`);
    expect(email.html).toContain(">Take the community survey</a>");
    expect(email.text).toContain(`Please: Take the community survey: https://potluck.example/survey/${token}`);
  });

  test("a send with the chip and no token is held; one with its token, or without the chip, goes", async () => {
    expect(missingSurveyLink({ body: chipBody(), fields: {} })).toBe(true);
    expect(missingSurveyLink({ body: chipBody(), fields: { community_survey_link: " " } })).toBe(true);
    expect(missingSurveyLink({ body: chipBody(), fields: { community_survey_link: "4f1c8a52-0000-4000-8000-000000000000" } })).toBe(false);
    expect(missingSurveyLink({ body: plainBody, fields: {} })).toBe(false);
  });

  test("only the daily run can make invites or read deliveries", async () => {
    for (const as of [() => db.asAnon(), () => db.asSignedIn(), () => db.asAdmin()]) {
      await as();
      expect(await db.error(`select create_survey_invites()`)).toMatch(/permission denied/);
      expect(await db.error(`select * from email_deliveries()`)).toMatch(/permission denied/);
    }
  });
});

/* ---------- versions pinned at send time ---------- */

test.describe("version pinned at send time", () => {
  test.beforeAll(reset);

  test("an email sent before a change keeps the old form; one sent after gets the new one", async () => {
    const email = await automaticEmail("Monthly");
    const a = await invited("Before", { emailId: email });
    await publish(FIXTURE);
    const b = await invited("After", { emailId: email });

    const openA = (await pub.open(a.token)) as { version: { number: number; questions: Question[] } };
    const openB = (await pub.open(b.token)) as { version: { number: number; questions: Question[] } };
    expect(openA.version.number).toBe(1);
    expect(openB.version.number).toBe(2);

    // Each validates against its own version.
    await pub.save(a.token, V1.location, { kind: "choice", choice: "kitchener" });
    expect(await pub.saveError(b.token, V1.location, { kind: "choice", choice: "kitchener" })).toMatch(/isn't in this survey/);
    await pub.save(b.token, Q.single, { kind: "choice", choice: "a" });
    expect(await pub.saveError(a.token, Q.single, { kind: "choice", choice: "a" })).toMatch(/isn't in this survey/);

    // Publishing again doesn't move either.
    await publish(FIXTURE.slice(0, 2));
    expect(((await pub.open(a.token)) as { version: { number: number } }).version.number).toBe(1);
    expect(((await pub.open(b.token)) as { version: { number: number } }).version.number).toBe(2);
  });
});

/* ---------- the public page ---------- */

test.describe("public flow", () => {
  let t: Awaited<ReturnType<typeof invited>>;
  test.beforeAll(async () => {
    await reset();
    await publish(FIXTURE);
    t = await invited("Pia");
  });
  const opens = async () => {
    await db.asOwner();
    return db.val<number>(`select count(*)::int from survey_events where invite_id = $1 and kind = 'link_opened'`, [t.inviteId]);
  };

  test("opening shows the person's version with no answers, and records one open per 10 minutes", async () => {
    const o = (await pub.open(t.token)) as { status: string; firstName: string; answers: unknown[]; version: { questions: Question[] } };
    expect(o.status).toBe("open");
    expect(o.firstName).toBe("Pia");
    expect(o.answers).toEqual([]);
    expect(o.version.questions.map((q) => q.id)).toEqual(FIXTURE.map((q) => q.id));
    expect(await opens()).toBe(1);
    await pub.open(t.token);
    expect(await opens()).toBe(1);
    await ageEvents(t.inviteId, "11 minutes");
    await pub.open(t.token);
    expect(await opens()).toBe(2);
  });

  test("opening doesn't start a response; the first answer does", async () => {
    await db.asOwner();
    expect(await db.val(`select count(*)::int from survey_responses where invite_id = $1`, [t.inviteId])).toBe(0);
    await pub.view(t.token, Q.short);
    await pub.save(t.token, Q.short, { kind: "text", text: "Uptown" }, 4200);
    await db.asOwner();
    const r = (await db.one<Row>(`select * from survey_responses where invite_id = $1`, [t.inviteId]))!;
    expect(r.source).toBe("email");
    expect(r.person_id).toBe(t.personId);
    expect(r.completed_at).toBeNull();
  });

  test("saving the same answer again changes nothing; a new answer replaces it", async () => {
    const answered = async () => {
      await db.asOwner();
      return db.val<number>(`select count(*)::int from survey_events where invite_id = $1 and kind = 'answered'`, [t.inviteId]);
    };
    const before = await answered();
    await pub.save(t.token, Q.short, { kind: "text", text: "Uptown" }, 100);
    expect(await answered()).toBe(before);
    await pub.save(t.token, Q.short, { kind: "text", text: "Downtown" }, 100);
    expect(await answered()).toBe(before + 1);
    await db.asOwner();
    expect(await db.val(`select count(*)::int from survey_answers a join survey_responses r on r.id = a.response_id where r.invite_id = $1`, [t.inviteId])).toBe(1);
  });

  test("a skip saves null and logs a skip", async () => {
    await pub.save(t.token, Q.long, null);
    await db.asOwner();
    expect(await db.val(`select value from survey_answers where question_id = $1`, [Q.long])).toBeNull();
    expect(await db.val(`select count(*)::int from survey_events where invite_id = $1 and kind = 'skipped'`, [t.inviteId])).toBe(1);
  });

  test("reopening resumes with the saved answers and the labels the person saw", async () => {
    await pub.save(t.token, Q.multi, { kind: "choices", choices: ["b", "other"], other: "Jam" });
    const o = (await pub.open(t.token)) as { answers: { questionId: string; value: unknown; labels: Record<string, string> }[] };
    expect(o.answers.map((a) => a.questionId).sort()).toEqual([Q.short, Q.long, Q.multi].sort());
    expect(o.answers.find((a) => a.questionId === Q.multi)!.labels).toEqual({ b: "Bread", other: "Other" });
    expect(o.answers.find((a) => a.questionId === Q.short)!.value).toEqual({ kind: "text", text: "Downtown" });
  });

  test("text answers: kind, blank, length caps", async () => {
    expect(await pub.saveError(t.token, Q.short, { kind: "text", text: "   " })).toMatch(/empty answer is a skip/);
    expect(await pub.saveError(t.token, Q.short, { kind: "text", text: "x".repeat(301) })).toMatch(/too long/);
    expect(await pub.saveError(t.token, Q.long, { kind: "text", text: "x".repeat(2001) })).toMatch(/too long/);
    await pub.save(t.token, Q.long, { kind: "text", text: "x".repeat(2000) });
    expect(await pub.saveError(t.token, Q.short, { kind: "choice", choice: "a" })).toMatch(/text answer/);
    expect(await pub.saveError(t.token, Q.short, { kind: "text", text: "a", extra: 1 })).toMatch(/text answer/);
    expect(await pub.saveError(t.token, Q.short, "Uptown")).toMatch(/must be an object/);
  });

  test("single choice: known ids, Other with text, nothing else", async () => {
    expect(await pub.saveError(t.token, Q.single, { kind: "choice", choice: "z" })).toMatch(/doesn't offer/);
    expect(await pub.saveError(t.token, Q.single, { kind: "choice", choice: null })).toMatch(/Pick a choice/);
    expect(await pub.saveError(t.token, Q.single, { kind: "choice", choice: "other" })).toMatch(/Say what Other is/);
    expect(await pub.saveError(t.token, Q.single, { kind: "choice", choice: "a", other: "x" })).toMatch(/needs the Other choice/);
    expect(await pub.saveError(t.token, Q.single, { kind: "choice", choice: "other", other: "x".repeat(301) })).toMatch(/too long/);
    expect(await pub.saveError(t.token, Q.single, { kind: "choices", choices: ["a"] })).toMatch(/doesn't fit/);
    await pub.save(t.token, Q.single, { kind: "choice", choice: "other", other: "Pears" });
  });

  test("multiple choice: at least one, each once, known ids", async () => {
    expect(await pub.saveError(t.token, Q.multi, { kind: "choices", choices: [] })).toMatch(/at least one/);
    expect(await pub.saveError(t.token, Q.multi, { kind: "choices", choices: ["a", "a"] })).toMatch(/once/);
    expect(await pub.saveError(t.token, Q.multi, { kind: "choices", choices: ["a", "zz"] })).toMatch(/doesn't offer/);
    expect(await pub.saveError(t.token, Q.multi, { kind: "choices", choices: ["a", 1] })).toMatch(/at least one/);
  });

  test("ranking: unique ids, known ids, Other with text", async () => {
    expect(await pub.saveError(t.token, Q.rank, { kind: "rank", ranked: ["a", "b", "a"] })).toMatch(/once/);
    expect(await pub.saveError(t.token, Q.rank, { kind: "rank", ranked: ["a", "nope"] })).toMatch(/doesn't offer/);
    expect(await pub.saveError(t.token, Q.rank, { kind: "rank", ranked: ["other"] })).toMatch(/Say what Other is/);
    expect(await pub.saveError(t.token, Q.rank, { kind: "choices", choices: ["a"] })).toMatch(/doesn't fit/);
    await pub.save(t.token, Q.rank, { kind: "rank", ranked: ["c", "other", "a"], other: "Olives" });
  });

  test("Other is refused where the question doesn't offer it, and unknown questions are refused", async () => {
    await publish([{ ...FIXTURE[2], allowOther: false }, FIXTURE[0]]);
    const u = await invited("Noother");
    expect(await pub.saveError(u.token, Q.single, { kind: "choice", choice: "other", other: "x" })).toMatch(/doesn't offer/);
    expect(await pub.saveError(u.token, "d0000000-0000-4000-8000-000000000009", null)).toMatch(/isn't in this survey/);
    expect(await pub.saveError(u.token, Q.short, null)).toMatch(/needs an answer/);
  });

  test("finishing needs every required question answered", async () => {
    const u = await invited("Required");
    const message = await (async () => {
      await db.asAnon();
      return db.error(`select survey_finish($1)`, [u.token]);
    })();
    // The version from the test before: an optional single choice, then the required short text.
    expect(message).toBe(`unanswered:${Q.short}`);
    await pub.save(u.token, Q.short, { kind: "text", text: "Here" });
    await pub.finish(u.token);
    expect((await pub.open(u.token)).status).toBe("finished");
  });

  test("finishing twice is fine; saving or viewing after finishing is refused", async () => {
    await pub.finish(t.token);
    await pub.finish(t.token);
    await db.asOwner();
    expect(await db.val(`select count(*)::int from survey_events where invite_id = $1 and kind = 'finished'`, [t.inviteId])).toBe(1);
    expect(await pub.saveError(t.token, Q.short, { kind: "text", text: "Late" })).toMatch(/finished/);
    await db.asAnon();
    expect(await db.error(`select survey_view_question($1, $2)`, [t.token, Q.short])).toMatch(/finished/);
    expect((await pub.open(t.token)) as Row).toEqual({ status: "finished", firstName: "Pia" });
  });

  test("finishing a link that's already finished succeeds", async () => {
    const u = await invited("Twice");
    await pub.save(u.token, Q.short, { kind: "text", text: "x" });
    await pub.finish(u.token);
    await db.asAnon();
    await db.q(`select survey_finish($1)`, [u.token]);
    await db.asOwner();
    expect(await db.val(`select count(*)::int from survey_events where invite_id = $1 and kind = 'finished'`, [u.inviteId])).toBe(1);
  });

  test("a survey with nothing required can be finished blank", async () => {
    await publish([FIXTURE[1]]);
    const u = await invited("Blank");
    await pub.finish(u.token);
    expect((await pub.open(u.token)).status).toBe("finished");
  });
});

/* ---------- link states ---------- */

test.describe("states", () => {
  test.beforeAll(async () => {
    await reset();
    await publish(FIXTURE);
  });

  test("an unknown token is not_found, and a malformed one is an error the seam never sends", async () => {
    await db.asAnon();
    expect(await db.val(`select survey_open(gen_random_uuid())`)).toEqual({ status: "not_found" });
    expect(await db.errorCode(`select survey_save_answer(gen_random_uuid(), $1, null, null)`, [Q.long])).toBe("P0002");
    expect(await db.errorCode(`select survey_finish(gen_random_uuid())`)).toBe("P0002");
  });

  test("closed 60 days after the email went out, open the day before", async () => {
    const t = await invited("Old");
    await db.q(`update email_sends set sent_at = now() - interval '59 days' where id = $1`, [t.sendId]);
    expect((await pub.open(t.token)).status).toBe("open");
    await db.asOwner();
    await db.q(`update email_sends set sent_at = now() - interval '61 days' where id = $1`, [t.sendId]);
    expect((await pub.open(t.token)) as Row).toEqual({ status: "closed", firstName: "Old" });
    expect(await pub.saveError(t.token, Q.short, { kind: "text", text: "x" })).toMatch(/closed/);
    await db.asAnon();
    expect(await db.errorCode(`select survey_finish($1)`, [t.token])).toBe("55000");
  });

  test("closed when the person is no longer a member, open again if they rejoin", async () => {
    const t = await invited("Leaver");
    await db.q(`delete from memberships where person_id = $1`, [t.personId]);
    expect((await pub.open(t.token)).status).toBe("closed");
    await db.asOwner();
    await db.q(`insert into memberships (person_id, joined_at, ends_at) values ($1, now(), current_date + 30)`, [t.personId]);
    expect((await pub.open(t.token)).status).toBe("open");
  });

  test("finished stays finished after the link closes", async () => {
    const t = await invited("Done");
    await pub.save(t.token, Q.short, { kind: "text", text: "x" });
    await pub.finish(t.token);
    await db.asOwner();
    await db.q(`update email_sends set sent_at = now() - interval '200 days' where id = $1`, [t.sendId]);
    await db.q(`delete from memberships where person_id = $1`, [t.personId]);
    expect((await pub.open(t.token)).status).toBe("finished");
  });

  test("more than 120 writes a minute on one link are refused", async () => {
    const t = await invited("Script");
    await db.asAnon();
    let refused = 0;
    let code = "";
    for (let i = 0; i < 125; i++) {
      try {
        await db.pg.query(`select survey_view_question($1, $2)`, [t.token, Q.short]);
      } catch (e) {
        refused++;
        code = String((e as { code?: string }).code);
      }
    }
    expect(refused).toBe(5);
    expect(code).toBe("54000");
    // A minute later it works again.
    await db.asOwner();
    await db.q(`update survey_invites set rate_window_at = rate_window_at - interval '2 minutes' where id = $1`, [t.inviteId]);
    await pub.view(t.token, Q.short);
  });

  test("unchanged re-saves count towards the limit too", async () => {
    const t = await invited("Resaver");
    const same = json({ kind: "text", text: "Same" });
    await db.asAnon();
    for (let i = 0; i < 120; i++) await db.pg.query(`select survey_save_answer($1, $2, $3::jsonb, null)`, [t.token, Q.short, same]);
    expect(await db.errorCode(`select survey_save_answer($1, $2, $3::jsonb, null)`, [t.token, Q.short, same])).toBe("54000");
    await db.asOwner();
    expect(await db.val(`select count(*)::int from survey_events where invite_id = $1 and kind = 'answered'`, [t.inviteId])).toBe(1);
  });

  test("seeing the same question again within 5 seconds is one view", async () => {
    const t = await invited("Viewer");
    await pub.view(t.token, Q.short);
    await pub.view(t.token, Q.short);
    await pub.view(t.token, Q.long);
    const views = async () => {
      await db.asOwner();
      return db.val<number>(`select count(*)::int from survey_events where invite_id = $1 and kind = 'question_viewed'`, [t.inviteId]);
    };
    expect(await views()).toBe(2);
    await ageEvents(t.inviteId, "6 seconds");
    await pub.view(t.token, Q.short);
    expect(await views()).toBe(3);
  });
});

/* ---------- security ---------- */

test.describe("security", () => {
  const TABLES = ["surveys", "survey_questions", "survey_drafts", "survey_versions", "survey_invites", "survey_responses", "survey_answers", "survey_events"];
  const ADMIN_CALLS = [
    `select save_survey_draft('[]'::jsonb)`, `select discard_survey_draft()`, `select publish_survey_draft()`,
    `select survey_answers_insights('all', null, null)`, `select survey_sends_insights('all', null, null)`,
    `select survey_question_health()`, `select survey_editor()`,
    `select survey_responses_list('all', null, null, null, null, null, null, null, 50, 0)`,
    `select survey_response(gen_random_uuid())`, `select survey_person_responses(gen_random_uuid())`,
  ];
  const INTERNAL = [
    `select survey_mirror_intake(gen_random_uuid())`, `select * from survey_invite_by_token(gen_random_uuid())`,
    `select survey_health('{}'::uuid[])`, `select survey_response_json(gen_random_uuid(), true)`, `select survey_assert_writable(gen_random_uuid())`,
  ];
  let a: Awaited<ReturnType<typeof invited>>;
  let b: Awaited<ReturnType<typeof invited>>;

  test.beforeAll(async () => {
    await reset();
    await publish(FIXTURE);
    a = await invited("Alice");
    b = await invited("Bruno");
    await pub.save(a.token, Q.short, { kind: "text", text: "Alice's secret" });
    await pub.save(b.token, Q.short, { kind: "text", text: "Bruno's answer" });
  });

  test("anon sees no survey rows and can't call admin or internal functions", async () => {
    await db.asAnon();
    for (const table of TABLES) expect(await db.q(`select * from ${table}`), table).toEqual([]);
    for (const sql of [...ADMIN_CALLS, ...INTERNAL]) expect(await db.error(sql), sql).toMatch(/permission denied/);
  });

  test("anon can't write to survey tables directly", async () => {
    await db.asAnon();
    expect(await db.error(`insert into survey_events (invite_id, kind) values ($1, 'finished')`, [a.inviteId])).toMatch(/row-level security|permission denied/);
    await db.q(`update survey_responses set completed_at = now()`);
    await db.asOwner();
    expect(await db.val(`select count(*)::int from survey_responses where completed_at is not null`)).toBe(0);
  });

  test("a signed-in non-admin sees no rows and is refused by every admin function", async () => {
    await db.asSignedIn("someone@example.org");
    for (const table of TABLES) expect(await db.q(`select * from ${table}`), table).toEqual([]);
    for (const sql of ADMIN_CALLS) expect(await db.error(sql), sql).toMatch(/Only admins/);
    for (const sql of INTERNAL) expect(await db.error(sql), sql).toMatch(/permission denied/);
  });

  test("a token shows only its own person's first name and answers, never an email", async () => {
    const o = await pub.open(a.token);
    const text = JSON.stringify(o);
    expect(text).toContain("Alice's secret");
    expect(text).not.toContain("Bruno");
    expect(text).not.toMatch(/@example\.org/);
    expect(Object.keys(o).sort()).toEqual(["answers", "firstName", "status", "version"]);
    const ob = JSON.stringify(await pub.open(b.token));
    expect(ob).not.toContain("Alice");
  });

  test("an admin reads every table", async () => {
    await db.asAdmin();
    for (const table of TABLES) expect((await db.q(`select * from ${table}`)).length, table).toBeGreaterThan(0);
  });
});

/* ---------- answers insights ---------- */

test.describe("answers insights", () => {
  test.beforeAll(async () => {
    await reset();
    await publish(FIXTURE);
  });

  /** n people who answer short (with time), rank, single, and optionally finish. */
  async function responders(n: number, opts: { finish?: boolean; ranked?: string[]; prefix?: string } = {}) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const t = await invited(`${opts.prefix ?? "R"}${i}`);
      await pub.view(t.token, Q.short);
      await pub.save(t.token, Q.short, { kind: "text", text: `Answer ${i}` }, 10_000);
      await pub.save(t.token, Q.rank, { kind: "rank", ranked: opts.ranked ?? ["a", "b"] }, 5_000);
      await pub.save(t.token, Q.single, { kind: "choice", choice: "b" });
      if (opts.finish !== false) await pub.finish(t.token);
      out.push(t);
    }
    return out;
  }

  test("under 5 people: rates, average ranks and medians are null; counts are real", async () => {
    await responders(4);
    const ai = await answers();
    expect(ai.headline).toEqual({ completionRate: null, previousRate: null, started: 4, finished: 4 });
    const short = insightFor(ai, Q.short).health;
    expect(short).toEqual({ reached: 4, answered: 4, skipped: 0, leftHere: 0, medianSeconds: null });
    expect(insightFor(ai, Q.rank).ranks!.find((r) => r.choiceId === "a")).toMatchObject({ rankedBy: 4, averageRank: null });
    expect(insightFor(ai, Q.single).choices!.find((c) => c.choiceId === "b")).toMatchObject({ count: 4 });
  });

  test("at 5 people they appear", async () => {
    await responders(1, { prefix: "Fifth" });
    const ai = await answers();
    expect(ai.headline).toMatchObject({ completionRate: 1, started: 5, finished: 5 });
    expect(insightFor(ai, Q.short).health.medianSeconds).toBe(10);
    const ranks = insightFor(ai, Q.rank).ranks!;
    expect(ranks.find((r) => r.choiceId === "a")).toMatchObject({ rankedBy: 5, averageRank: 1 });
    expect(ranks.find((r) => r.choiceId === "b")).toMatchObject({ rankedBy: 5, averageRank: 2 });
    expect(ranks.find((r) => r.choiceId === "c")).toMatchObject({ rankedBy: 0, averageRank: null });
  });

  test("started means a first answer: opening alone doesn't count, a skip does", async () => {
    const opener = await invited("Opener");
    await pub.open(opener.token);
    await pub.view(opener.token, Q.short);
    expect((await answers()).headline.started).toBe(5);
    const skipper = await invited("Skipper");
    await pub.save(skipper.token, Q.long, null);
    const h = (await answers()).headline;
    expect(h).toMatchObject({ started: 6, finished: 5 });
    expect(h.completionRate).toBeCloseTo(5 / 6, 4);
  });

  test("left here adds up to the unfinished responses", async () => {
    const stuck = await invited("Stuck");
    await pub.view(stuck.token, Q.short);
    await pub.save(stuck.token, Q.short, { kind: "text", text: "x" });
    await pub.view(stuck.token, Q.multi);
    const ai = await answers();
    const unfinished = ai.headline.started - ai.headline.finished;
    expect(ai.questions.reduce((sum, q) => sum + q.health.leftHere, 0)).toBe(unfinished);
    expect(insightFor(ai, Q.multi).health.leftHere).toBe(1);
    // Skipper never viewed a question: stopped at their last answer.
    expect(insightFor(ai, Q.long).health).toMatchObject({ leftHere: 1, skipped: 1, answered: 0 });
  });

  test("median ignores times over 30 minutes and uses each person's first answer", async () => {
    const slow = await invited("Slow");
    await pub.save(slow.token, Q.long, { kind: "text", text: "late" }, 31 * 60_000);
    await pub.save(slow.token, Q.long, { kind: "text", text: "edit" }, 1_000);
    const ai = await answers();
    expect(insightFor(ai, Q.long).health.medianSeconds).toBeNull();
  });

  test("period filter: responses started before it drop out, and the previous rate compares", async () => {
    await db.asOwner();
    await db.q(`update survey_responses set started_at = now() - interval '45 days' where completed_at is not null`);
    const recent = await answers("30d");
    expect(recent.headline).toMatchObject({ started: 3, finished: 0, completionRate: null, previousRate: 1 });
    const all = await answers("all");
    expect(all.headline.previousRate).toBeNull();
    expect(await db.error(`select survey_answers_insights('7d', null, null)`)).toMatch(/Unknown period/);
  });

  test("version filter shows only that version's questions and responses", async () => {
    await publish(FIXTURE.slice(0, 2));
    const t = await invited("V3");
    await pub.save(t.token, Q.short, { kind: "text", text: "v3" });
    const v3 = await answers("all", 3);
    expect(v3.headline.started).toBe(1);
    expect(v3.questions.map((q) => q.question.id)).toEqual([Q.short, Q.long]);
    const v2 = await answers("all", 2);
    expect(v2.questions).toHaveLength(5);
    expect(insightFor(await answers(), Q.short).versions).toEqual([2, 3]);
  });

  test("questions no longer asked come last; choices no longer offered are retired", async () => {
    await publish([{ ...FIXTURE[4], choices: [abc[0], { id: "b", label: "Sourdough" }] }, FIXTURE[0]]);
    const ai = await answers();
    expect(ai.questions[0].question.id).toBe(Q.rank);
    expect(ai.questions[1].question.id).toBe(Q.short);
    const ranks = insightFor(ai, Q.rank).ranks!;
    expect(ranks.find((r) => r.choiceId === "c")).toMatchObject({ retired: true, label: "Cheese" });
    expect(ranks.find((r) => r.choiceId === "b")).toMatchObject({ retired: false, label: "Sourdough" });
    expect(ranks.find((r) => r.choiceId === "other")).toMatchObject({ retired: false });
    expect(insightFor(ai, Q.single).choices!.every((c) => c.retired)).toBe(true);
  });

  test("a version's choices come from that version only", async () => {
    const v2 = insightFor(await answers("all", 2), Q.rank).ranks!;
    expect(v2.find((r) => r.choiceId === "b")).toMatchObject({ label: "Bread" });
    const all = insightFor(await answers("all"), Q.rank).ranks!;
    expect(all.find((r) => r.choiceId === "b")).toMatchObject({ label: "Sourdough" });
  });

  test("median uses each person's first answer, and drops it when that answer had no time", async () => {
    await publish(FIXTURE);
    for (let i = 0; i < 5; i++) {
      const t = await invited(`Timeless${i}`);
      await pub.save(t.token, Q.multi, { kind: "choices", choices: ["a"] }, null);
      await pub.save(t.token, Q.multi, { kind: "choices", choices: ["b"] }, 3000);
    }
    expect(insightFor(await answers(), Q.multi).health.medianSeconds).toBeNull();
  });

  test("tag filter keeps people who have the tag", async () => {
    await db.asOwner();
    const tag = await db.val<string>(`insert into tags (name) values ('Volunteers') returning id`);
    await db.q(`insert into member_tags (person_id, tag_id) select p.id, $1 from people p where p.first_name in ('R0', 'R1')`, [tag]);
    expect((await answers("all", null, tag)).headline.started).toBe(2);
    expect((await sends("all", null, tag)).total.sent).toBe(2);
  });

  test("typed text and Other text are listed newest first", async () => {
    const t = await invited("Typer");
    await pub.save(t.token, Q.rank, { kind: "rank", ranked: ["other"], other: "Figs" });
    const texts = insightFor(await answers(), Q.rank).texts;
    expect(texts[0]).toMatchObject({ text: "Figs", personName: "Typer Test" });
    expect(insightFor(await answers(), Q.short).texts.length).toBeGreaterThanOrEqual(5);
  });
});

/* ---------- sends insights ---------- */

test.describe("sends insights", () => {
  test.beforeAll(async () => {
    await reset();
    await publish(FIXTURE);
  });

  test("funnel per send, by nth, weekday, hour and tenure", async () => {
    // Monday 23 Nov 2026, 10:30 in Toronto (15:30 UTC); Tuesday 24 Nov, 9:15 Toronto.
    const monday = "2026-11-23T15:30:00Z";
    const tuesday = "2026-11-24T14:15:00Z";
    const welcome = await automaticEmail("Welcome");
    const checkin = await automaticEmail("Check-in");
    const people = [];
    for (const [i, joinedAgo] of ["5 days", "3 months", "9 months", "2 years"].entries()) {
      const t = await invited(`S${i}`, { emailId: welcome, joinedAgo });
      await db.q(`update email_sends set sent_at = $2 where id = $1`, [t.sendId, monday]);
      await db.q(`update memberships set joined_at = $2::timestamptz - $3::interval where person_id = $1`, [t.personId, monday, joinedAgo]);
      people.push(t);
    }
    await pub.open(people[0].token);
    await pub.open(people[1].token);
    await pub.open(people[2].token);
    await pub.save(people[0].token, Q.short, { kind: "text", text: "x" });
    await pub.save(people[1].token, Q.short, { kind: "text", text: "x" });
    await pub.finish(people[0].token);

    // A second invite for S0, from another email on Tuesday.
    const again = await sending(checkin, people[0].personId);
    await createInvites();
    await sent(again, tuesday);
    // A send that isn't sent yet doesn't count.
    await sending(checkin, people[1].personId);
    await createInvites();

    const s = await sends();
    expect(s.total).toEqual({ sent: 5, opened: 3, started: 2, finished: 1 });
    expect(s.sends.map((x) => [x.emailName, x.sentOn, x.sent])).toEqual([
      ["Check-in", "2026-11-24", 1],
      ["Welcome", "2026-11-23", 4],
    ]);
    expect(s.sends[1]).toMatchObject({ opened: 3, started: 2, finished: 1, versionNumber: 2 });
    expect(s.byNth).toEqual([
      { nth: 1, sent: 4, opened: 3, started: 2, finished: 1 },
      { nth: 2, sent: 1, opened: 0, started: 0, finished: 0 },
    ]);
    expect(s.byWeekday.map((x) => [x.label, x.sent])).toEqual([["Monday", 4], ["Tuesday", 1]]);
    expect(s.byHour.map((x) => [x.label, x.sent])).toEqual([["9 am", 1], ["10 am", 4]]);
    expect(s.byTenure.map((x) => [x.label, x.sent])).toEqual([
      // S0 twice (Monday and Tuesday), both in their first month.
      ["First month", 2],
      ["1 to 6 months", 1],
      ["6 to 12 months", 1],
      ["Over a year", 1],
    ]);
    // Period: sent before the last 30 days drop out.
    await db.asOwner();
    await db.q(`update email_sends set sent_at = now() - interval '40 days' where id = $1`, [again]);
    expect((await sends("30d")).total.sent).toBe(4);
    await db.asOwner();
    await db.q(`update email_sends set sent_at = now() - interval '40 days' where status = 'sent'`);
    expect((await sends("30d")).total.sent).toBe(0);
    expect((await sends("90d")).total.sent).toBe(5);
    expect((await sends("all", 1)).total.sent).toBe(0);
  });
});

/* ---------- responses ---------- */

test.describe("responses", () => {
  let finished: Awaited<ReturnType<typeof invited>>;
  let stuck: Awaited<ReturnType<typeof invited>>;
  let second: Awaited<ReturnType<typeof invited>>;

  test.beforeAll(async () => {
    await reset();
    await db.asOwner();
    await db.q(`delete from people where email = 'zoe@example.org'`);
    const zoe = await person("Zoe", { email: "zoe@example.org" });
    await db.asAnon();
    await db.q(`select submit_intake(gen_random_uuid(), 'Zoe', 'Test', 'Zoe@Example.org', 'sdc-members', $1::jsonb, null)`, [
      json({ topics: [], ways: [], location: "Waterloo", timeAvailable: "", hopes: "From the form" }),
    ]);
    await publish(FIXTURE);
    const email = await automaticEmail("Survey");
    finished = await invited("Fin", { emailId: email });
    await pub.save(finished.token, Q.short, { kind: "text", text: "a" });
    await pub.save(finished.token, Q.multi, { kind: "choices", choices: ["a", "c"] });
    await pub.finish(finished.token);
    stuck = await invited("Stuck", { emailId: email });
    await pub.view(stuck.token, Q.short);
    await pub.save(stuck.token, Q.short, { kind: "text", text: "b" });
    await pub.view(stuck.token, Q.single);
    // Zoe's second email (nth 1 for email; the form response has no nth).
    const sid = await sending(email, zoe);
    await createInvites();
    await sent(sid);
    const inv = await inviteFor(sid);
    second = { personId: zoe, sendId: sid, token: inv.token, inviteId: inv.id, nth: inv.nth };
    await pub.save(second.token, Q.multi, { kind: "choices", choices: ["c"] });
  });

  test("lists every response, newest activity first, with its summary", async () => {
    const all = await list();
    expect(all.total).toBe(4);
    expect(all.rows[0].id).toBeDefined();
    const fin = all.rows.find((r) => r.name === "Fin Test")!;
    expect(fin).toMatchObject({ source: "email", versionNumber: 2, nth: 1, emailName: "Survey", answeredCount: 2, questionCount: 5, stoppedAt: null });
    expect(fin.completedAt).not.toBeNull();
    const form = all.rows.find((r) => r.source === "intake_form")!;
    expect(form).toMatchObject({ name: "Zoe Test", email: "zoe@example.org", nth: null, emailName: null, versionNumber: 1 });
  });

  test("status filter", async () => {
    expect((await list({ status: "finished" })).total).toBe(2);
    expect((await list({ status: "unfinished" })).total).toBe(2);
  });

  test("question and choice drill-down", async () => {
    expect((await list({ question: Q.short })).total).toBe(2);
    expect((await list({ question: Q.multi, choice: "c" })).total).toBe(2);
    expect((await list({ question: Q.multi, choice: "a" })).total).toBe(1);
    expect((await list({ question: Q.multi, choice: "b" })).total).toBe(0);
  });

  test("left at and nth", async () => {
    const left = await list({ leftAt: Q.single });
    expect(left.total).toBe(1);
    expect(left.rows[0]).toMatchObject({ name: "Stuck Test", stoppedAt: 3 });
    expect((await list({ nth: 1 })).total).toBe(3);
    expect((await list({ nth: 2 })).total).toBe(0);
  });

  test("pagination", async () => {
    const all = (await list()).rows.map((r) => r.id);
    const p1 = await list({ limit: 3, offset: 0 });
    const p2 = await list({ limit: 3, offset: 3 });
    expect(p1.total).toBe(4);
    expect([...p1.rows, ...p2.rows].map((r) => r.id)).toEqual(all);
    expect(p2.rows).toHaveLength(1);
  });

  test("one response in full, and every response a person gave (email and form)", async () => {
    await db.asOwner();
    const rid = await db.val<string>(`select id from survey_responses where invite_id = $1`, [finished.inviteId]);
    const detail = await admin<Row & { questions: Question[]; answers: { questionId: string }[] }>(`select survey_response($1)`, [rid]);
    expect(detail.questions.map((q) => q.id)).toEqual(FIXTURE.map((q) => q.id));
    expect(detail.answers.map((a) => a.questionId)).toEqual([Q.short, Q.multi]);
    expect(await admin(`select survey_response(gen_random_uuid())`)).toBeNull();

    const zoe = await admin<(Row & { source: string; answers: unknown[] })[]>(`select survey_person_responses($1)`, [second.personId]);
    expect(zoe.map((r) => r.source).sort()).toEqual(["email", "intake_form"]);
    expect(zoe.find((r) => r.source === "intake_form")!.answers).toHaveLength(5);
  });

  test("the editor counts links still in progress", async () => {
    const e = await admin<{ inProgress: number; published: { number: number }; draft: { basedOn: number }; health: Record<string, Health> }>(`select survey_editor()`);
    expect(e.inProgress).toBe(2);
    expect(e.published.number).toBe(2);
    expect(e.draft.basedOn).toBe(2);
    expect(e.health[Q.short]).toMatchObject({ answered: 2 });
  });
});

/* ---------- the address bar ---------- */

test.describe("view state", () => {
  test("hand-edited numbers outside 1 to 100,000 are ignored", () => {
    const v = parseSurveyView(new URLSearchParams("tab=responses&version=99999999999&nth=-1&page=100001"));
    expect([v.version, v.nth, v.page]).toEqual([null, null, 1]);
    const ok = parseSurveyView(new URLSearchParams("tab=responses&version=3&nth=2&page=100000"));
    expect([ok.version, ok.nth, ok.page]).toEqual([3, 2, 100000]);
    expect(parseSurveyView(new URLSearchParams("tab=responses&page=2.5")).page).toBe(1);
  });
});
