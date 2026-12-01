-- The Community survey: the questions SDC asks its people again and again, by email. The intake form's
-- five questions become version 1, and every intake submission becomes a version 1 response.
-- docs/backend/community-survey.md explains the model. In short:
--
--   surveys           one row, slug 'community'
--   survey_questions  every question id ever used, with its type. A type change is a new question.
--   survey_drafts     what admins are editing (one per survey)
--   survey_versions   published snapshots of the questions. Never change.
--   survey_invites    one personal link per email sent with the "Community survey link" chip, pinned to
--                     the version published when the email went out. Which time this person was
--                     sent the survey (nth) is worked out when read: survey_invite_nth.
--   survey_responses  one per invite that was started, plus one per intake submission
--   survey_answers    one per question answered or skipped (value null = skipped)
--   survey_events     append-only: link opened, question seen, answered, skipped, finished
--
-- Members never sign in (PM, 23 Nov 2026): the token in /survey/<token> is the proof, like
-- people.unsubscribe_token for /refer/. Admins read through the security definer insight functions
-- below, which hide rates, averages and medians for groups smaller than MIN_GROUP (model.ts).

-- ---------- tables ----------

create table public.surveys (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  created_at timestamptz not null default now()
);

-- Ids are made by the editor and stay with a question while its meaning holds, so answers to the same
-- question can be read together across versions.
create table public.survey_questions (
  id uuid primary key,
  survey_id uuid not null references public.surveys (id) on delete cascade,
  type text not null check (type in ('short_text', 'long_text', 'single_choice', 'multi_choice', 'ranking')),
  created_at timestamptz not null default now()
);

create table public.survey_drafts (
  survey_id uuid primary key references public.surveys (id) on delete cascade,
  -- Question[] (model.ts), in order.
  questions jsonb not null default '[]'::jsonb check (jsonb_typeof(questions) = 'array'),
  -- The version the draft started from. Null before anything is published.
  based_on integer,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.people (id) on delete set null
);

create table public.survey_versions (
  id uuid primary key default gen_random_uuid(),
  survey_id uuid not null references public.surveys (id) on delete cascade,
  number integer not null check (number >= 1),
  published_at timestamptz not null default now(),
  published_by uuid references public.people (id) on delete set null,
  -- Question[] as published. Every id is in survey_questions.
  questions jsonb not null check (jsonb_typeof(questions) = 'array'),
  unique (survey_id, number)
);

create table public.survey_invites (
  id uuid primary key default gen_random_uuid(),
  -- The secret in the link. Plain like people.unsubscribe_token: it only opens this person's survey.
  token uuid not null unique default gen_random_uuid(),
  person_id uuid not null references public.people (id) on delete cascade,
  survey_id uuid not null references public.surveys (id) on delete cascade,
  -- The version published when the email was prepared. The person answers this one, whatever changes after.
  version_id uuid not null references public.survey_versions (id),
  send_id uuid unique references public.email_sends (id) on delete set null,
  created_at timestamptz not null default now(),
  -- The rate limit's window: writes through this link since rate_window_at (survey_assert_writable).
  rate_window_at timestamptz,
  rate_count integer not null default 0
);

create index survey_invites_person on public.survey_invites (person_id);

create table public.survey_responses (
  id uuid primary key default gen_random_uuid(),
  survey_id uuid not null references public.surveys (id) on delete cascade,
  invite_id uuid unique references public.survey_invites (id) on delete cascade,
  -- Intake rows have a person only if someone with that address is in People.
  person_id uuid references public.people (id) on delete set null,
  -- Intake rows only: who filled in the form, as typed. Email rows read the person.
  email text,
  first_name text,
  last_name text,
  version_id uuid not null references public.survey_versions (id),
  source text not null check (source in ('email', 'intake_form')),
  intake_submission_id uuid unique references public.intake_submissions (submission_id) on delete cascade,
  -- The first answer or skip.
  started_at timestamptz not null default now(),
  last_activity_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint source_has_origin check (
    (source = 'email' and invite_id is not null and intake_submission_id is null)
    or (source = 'intake_form' and intake_submission_id is not null and invite_id is null))
);

create index survey_responses_started on public.survey_responses (survey_id, started_at desc);
create index survey_responses_person on public.survey_responses (person_id);

create table public.survey_answers (
  response_id uuid not null references public.survey_responses (id) on delete cascade,
  question_id uuid not null references public.survey_questions (id),
  -- AnswerValue (model.ts). Null = skipped.
  value jsonb,
  -- Choice id -> the label the person saw.
  labels jsonb not null default '{}'::jsonb,
  answered_at timestamptz not null default now(),
  primary key (response_id, question_id)
);

create index survey_answers_question on public.survey_answers (question_id);

-- Email links write invite_id; intake rows (backfilled from page_visits) write response_id.
create table public.survey_events (
  id bigint generated always as identity primary key,
  invite_id uuid references public.survey_invites (id) on delete cascade,
  response_id uuid references public.survey_responses (id) on delete cascade,
  question_id uuid,
  kind text not null check (kind in ('link_opened', 'question_viewed', 'answered', 'skipped', 'finished')),
  -- Time on the question before answering it, from the page. Null when unknown.
  ms integer check (ms is null or ms >= 0),
  at timestamptz not null default now(),
  constraint event_has_owner check (invite_id is not null or response_id is not null)
);

create index survey_events_invite on public.survey_events (invite_id, at);
create index survey_events_response on public.survey_events (response_id) where response_id is not null;

-- A published version and the event log never change.
create function public.survey_row_is_final()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  raise exception '% rows never change', tg_table_name using errcode = '55000';
end;
$$;

-- One exception: deleting the admin who published clears published_by (the foreign key's set null).
create function public.survey_version_is_final()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.published_by is null
     and (new.id, new.survey_id, new.number, new.published_at, new.questions)
         is not distinct from (old.id, old.survey_id, old.number, old.published_at, old.questions) then
    return new;
  end if;
  raise exception 'survey_versions rows never change' using errcode = '55000';
end;
$$;

create trigger survey_versions_final
  before update or delete on public.survey_versions
  for each row execute function public.survey_version_is_final();

create trigger survey_events_final
  before update on public.survey_events
  for each row execute function public.survey_row_is_final();

-- How long a link works after its email went out (LINK_LIFETIME_DAYS in model.ts).
create function public.survey_link_lifetime()
returns interval
language sql immutable set search_path = ''
as $$ select interval '60 days' $$;

-- Below this many people, rates, averages and medians are null (MIN_GROUP in model.ts).
create function public.survey_min_group()
returns integer
language sql immutable set search_path = ''
as $$ select 5 $$;

-- ---------- checking questions and answers ----------

-- Raises 22023 unless p is Question[] the editor can save: known types, a prompt, at least two choices
-- on choice types, unique ids. "other" is the id of the Other choice, so no choice may use it. A
-- question id that was published keeps its type: changing the type makes a new question.
create function public.survey_check_questions(p_survey_id uuid, p jsonb)
returns void
language plpgsql stable set search_path = ''
as $$
declare
  q jsonb;
  c jsonb;
  t text;
  qid uuid;
  seen uuid[] := '{}';
  choice_ids text[];
  known text;
begin
  if jsonb_typeof(p) is distinct from 'array' then
    raise exception 'Questions must be a list' using errcode = '22023';
  end if;
  if jsonb_array_length(p) > 100 then
    raise exception 'A survey has at most 100 questions' using errcode = '22023';
  end if;
  for q in select value from jsonb_array_elements(p) loop
    if jsonb_typeof(q) is distinct from 'object' then
      raise exception 'Each question must be an object' using errcode = '22023';
    end if;
    begin
      qid := (q ->> 'id')::uuid;
    exception when invalid_text_representation then
      raise exception 'Question id % is not a uuid', q ->> 'id' using errcode = '22023';
    end;
    if qid is null or qid = any (seen) then
      raise exception 'Question ids must be present and unique' using errcode = '22023';
    end if;
    seen := seen || qid;
    t := q ->> 'type';
    if t is null or t not in ('short_text', 'long_text', 'single_choice', 'multi_choice', 'ranking') then
      raise exception 'Question % has an unknown type', qid using errcode = '22023';
    end if;
    if jsonb_typeof(q -> 'prompt') is distinct from 'string' or btrim(q ->> 'prompt') = ''
       or length(q ->> 'prompt') > 500 then
      raise exception 'Question % needs a prompt of at most 500 characters', qid using errcode = '22023';
    end if;
    if jsonb_typeof(q -> 'required') is distinct from 'boolean'
       or jsonb_typeof(q -> 'allowOther') is distinct from 'boolean'
       or jsonb_typeof(q -> 'choices') is distinct from 'array' then
      raise exception 'Question % is not in the expected shape', qid using errcode = '22023';
    end if;

    if t in ('single_choice', 'multi_choice', 'ranking') then
      if jsonb_array_length(q -> 'choices') < 2 or jsonb_array_length(q -> 'choices') > 50 then
        raise exception 'Question % needs between 2 and 50 choices', qid using errcode = '22023';
      end if;
      choice_ids := '{}';
      for c in select value from jsonb_array_elements(q -> 'choices') loop
        if jsonb_typeof(c) is distinct from 'object'
           or jsonb_typeof(c -> 'id') is distinct from 'string' or jsonb_typeof(c -> 'label') is distinct from 'string'
           or btrim(c ->> 'id') = '' or length(c ->> 'id') > 64 or c ->> 'id' = 'other'
           or btrim(c ->> 'label') = '' or length(c ->> 'label') > 300
           or c ->> 'id' = any (choice_ids) then
          raise exception 'Question % has a choice without a unique id and a label', qid using errcode = '22023';
        end if;
        choice_ids := choice_ids || (c ->> 'id');
      end loop;
    elsif jsonb_array_length(q -> 'choices') > 0 or (q ->> 'allowOther')::boolean then
      raise exception 'Text question % can''t have choices', qid using errcode = '22023';
    end if;

    select sq.type into known from public.survey_questions sq where sq.id = qid;
    if known is not null and known <> t and exists (
      select 1 from public.survey_versions v, jsonb_array_elements(v.questions) x
      where v.survey_id = p_survey_id and (x ->> 'id')::uuid = qid
    ) then
      raise exception 'Question % was published as %: a new type needs a new question', qid, known using errcode = '22023';
    end if;
  end loop;
end;
$$;

-- The questions as stored: only the fields in model.ts, prompts and labels trimmed.
create function public.survey_normalize_questions(p jsonb)
returns jsonb
language sql immutable set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', (q ->> 'id')::uuid::text,
    'type', q ->> 'type',
    'prompt', btrim(q ->> 'prompt'),
    'required', (q ->> 'required')::boolean,
    'choices', coalesce((
      select jsonb_agg(jsonb_build_object('id', c ->> 'id', 'label', btrim(c ->> 'label')) order by n)
      from jsonb_array_elements(q -> 'choices') with ordinality as cs(c, n)), '[]'::jsonb),
    'allowOther', (q ->> 'allowOther')::boolean
  ) order by i), '[]'::jsonb)
  from jsonb_array_elements(p) with ordinality as qs(q, i)
$$;

-- Raises 22023 unless p_value is an answer to p_question (one question from a version). Returns the
-- labels the person saw for the choices they picked. Null = skipped, refused when required. The Other
-- choice is the id "other", with its text in `other`.
create function public.survey_check_answer(p_question jsonb, p_value jsonb)
returns jsonb
language plpgsql immutable set search_path = ''
as $$
declare
  t text := p_question ->> 'type';
  allow_other boolean := coalesce((p_question ->> 'allowOther')::boolean, false);
  ids text[] := array(select c ->> 'id' from jsonb_array_elements(p_question -> 'choices') c);
  list_key text;
  picked text[];
  other text;
  labels jsonb;
begin
  if p_value is null or jsonb_typeof(p_value) = 'null' then
    if coalesce((p_question ->> 'required')::boolean, false) then
      raise exception 'This question needs an answer' using errcode = '22023';
    end if;
    return '{}'::jsonb;
  end if;
  if jsonb_typeof(p_value) <> 'object' then
    raise exception 'An answer must be an object' using errcode = '22023';
  end if;

  if t in ('short_text', 'long_text') then
    if p_value ->> 'kind' is distinct from 'text' or jsonb_typeof(p_value -> 'text') is distinct from 'string'
       or exists (select 1 from jsonb_object_keys(p_value) k where k not in ('kind', 'text')) then
      raise exception 'A text answer is {kind: "text", text}' using errcode = '22023';
    end if;
    if btrim(p_value ->> 'text') = '' then
      raise exception 'An empty answer is a skip: send null' using errcode = '22023';
    end if;
    if length(p_value ->> 'text') > (case t when 'long_text' then 2000 else 300 end) then
      raise exception 'This answer is too long' using errcode = '22023';
    end if;
    return '{}'::jsonb;
  end if;

  list_key := case t when 'single_choice' then 'choice' when 'multi_choice' then 'choices' else 'ranked' end;
  if p_value ->> 'kind' is distinct from (case t when 'single_choice' then 'choice' when 'multi_choice' then 'choices' else 'rank' end)
     or exists (select 1 from jsonb_object_keys(p_value) k where k not in ('kind', list_key, 'other'))
     or (p_value ? 'other' and jsonb_typeof(p_value -> 'other') is distinct from 'string') then
    raise exception 'This answer doesn''t fit a % question', t using errcode = '22023';
  end if;

  if t = 'single_choice' then
    if jsonb_typeof(p_value -> 'choice') is distinct from 'string' then
      raise exception 'Pick a choice, or send null to skip' using errcode = '22023';
    end if;
    picked := array[p_value ->> 'choice'];
  else
    if jsonb_typeof(p_value -> list_key) is distinct from 'array' or jsonb_array_length(p_value -> list_key) = 0
       or exists (select 1 from jsonb_array_elements(p_value -> list_key) x where jsonb_typeof(x) <> 'string') then
      raise exception 'Pick at least one choice, or send null to skip' using errcode = '22023';
    end if;
    picked := array(select x from jsonb_array_elements_text(p_value -> list_key) x);
    if cardinality(picked) <> (select count(distinct x) from unnest(picked) x) then
      raise exception 'Each choice can be picked once' using errcode = '22023';
    end if;
  end if;

  if exists (select 1 from unnest(picked) x where not (x = any (ids) or (x = 'other' and allow_other))) then
    raise exception 'This answer has a choice the question doesn''t offer' using errcode = '22023';
  end if;
  other := btrim(coalesce(p_value ->> 'other', ''));
  if 'other' = any (picked) and other = '' then
    raise exception 'Say what Other is' using errcode = '22023';
  end if;
  if not ('other' = any (picked)) and other <> '' then
    raise exception 'Other text needs the Other choice' using errcode = '22023';
  end if;
  if length(other) > 300 then
    raise exception 'The Other answer is too long' using errcode = '22023';
  end if;

  select coalesce(jsonb_object_agg(x, coalesce(
    (select c ->> 'label' from jsonb_array_elements(p_question -> 'choices') c where c ->> 'id' = x), 'Other')), '{}'::jsonb)
  into labels
  from unnest(picked) x;
  return labels;
end;
$$;

-- ---------- the survey, version 1 and the draft ----------

insert into public.surveys (slug) values ('community');

-- The intake form as it was (src/features/intake/copy.ts). Fixed ids, so the backfill and the
-- intake trigger below can find them.
create function public.survey_intake_questions()
returns jsonb
language sql immutable set search_path = ''
as $$
  select jsonb_build_array(
    jsonb_build_object('id', '00000000-0000-4000-8000-00000000a001', 'type', 'ranking', 'required', false, 'allowOther', true,
      'prompt', 'Which topics would you most like to see featured in SDC’s monthly member emails?',
      'choices', jsonb_build_array(
        jsonb_build_object('id', 'housing', 'label', 'Housing, tenant rights, and eviction prevention'),
        jsonb_build_object('id', 'homelessness', 'label', 'Homelessness, encampments, and ending chronic homelessness'),
        jsonb_build_object('id', 'climate', 'label', 'Climate resilience, environmental justice, and community-led climate action'),
        jsonb_build_object('id', 'lived-expertise', 'label', 'Lived expertise and community-led policy change'),
        jsonb_build_object('id', 'grassroots', 'label', 'Grassroots groups, community organizing, and the Civic Hub'),
        jsonb_build_object('id', 'neighbourhood', 'label', 'Neighbourhood connections and community-building'),
        jsonb_build_object('id', 'research', 'label', 'Research, policy, and social justice'),
        jsonb_build_object('id', 'arts', 'label', 'Arts-based approaches to civic and community engagement'))),
    jsonb_build_object('id', '00000000-0000-4000-8000-00000000a002', 'type', 'multi_choice', 'required', false, 'allowOther', true,
      'prompt', 'How would you most like to connect with SDC? (Select all that apply.)',
      'choices', jsonb_build_array(
        jsonb_build_object('id', 'events', 'label', 'Receive invitations to occasional workshops, discussions, or community events'),
        jsonb_build_object('id', 'expertise', 'label', 'Be contacted about opportunities to share my knowledge, skills, or lived experience'),
        jsonb_build_object('id', 'campaigns', 'label', 'Receive invitations to participate in campaigns or community actions'),
        jsonb_build_object('id', 'informed', 'label', 'For now, I''d prefer to just stay informed about SDC''s work on local issues'))),
    jsonb_build_object('id', '00000000-0000-4000-8000-00000000a003', 'type', 'single_choice', 'required', false, 'allowOther', false,
      'prompt', 'Where are you based?',
      'choices', jsonb_build_array(
        jsonb_build_object('id', 'cambridge', 'label', 'Cambridge'),
        jsonb_build_object('id', 'kitchener', 'label', 'Kitchener'),
        jsonb_build_object('id', 'waterloo', 'label', 'Waterloo'),
        jsonb_build_object('id', 'north-dumfries', 'label', 'North Dumfries'),
        jsonb_build_object('id', 'woolwich', 'label', 'Woolwich'),
        jsonb_build_object('id', 'wellesley', 'label', 'Wellesley'),
        jsonb_build_object('id', 'wilmot', 'label', 'Wilmot'),
        jsonb_build_object('id', 'outside', 'label', 'Outside Waterloo Region'))),
    jsonb_build_object('id', '00000000-0000-4000-8000-00000000a004', 'type', 'single_choice', 'required', false, 'allowOther', false,
      'prompt', 'If an opportunity becomes available for you to get involved (in an SDC campaign, event, focus group, etc.), how much time would usually feel manageable?',
      'choices', jsonb_build_array(
        jsonb_build_object('id', 'quick', 'label', 'A few minutes for a quick action'),
        jsonb_build_object('id', 'few-hours', 'label', 'A few hours for an event or activity'),
        jsonb_build_object('id', 'ongoing', 'label', 'I’m open to an ongoing volunteer role'),
        jsonb_build_object('id', 'depends', 'label', 'It depends on the opportunity'),
        jsonb_build_object('id', 'informed', 'label', 'I just want to stay informed for now'))),
    jsonb_build_object('id', '00000000-0000-4000-8000-00000000a005', 'type', 'long_text', 'required', false, 'allowOther', false,
      'prompt', 'What would make being part of SDC useful or meaningful to you?',
      'choices', '[]'::jsonb)
  )
$$;

insert into public.survey_questions (id, survey_id, type)
select (q ->> 'id')::uuid, s.id, q ->> 'type'
from public.surveys s, jsonb_array_elements(public.survey_intake_questions()) q
where s.slug = 'community';

insert into public.survey_versions (survey_id, number, published_at, questions)
select s.id, 1, coalesce((select min(created_at) from public.intake_submissions), now()), public.survey_intake_questions()
from public.surveys s where s.slug = 'community';

insert into public.survey_drafts (survey_id, questions, based_on)
select s.id, public.survey_intake_questions(), 1 from public.surveys s where s.slug = 'community';

-- ---------- intake submissions are version 1 responses ----------

-- One intake label as a choice id from that question, or null when the label isn't one of them
-- (older wording, or typed text).
create function public.survey_intake_choice(p_question jsonb, p_label text)
returns text
language sql immutable set search_path = ''
as $$
  select case when p_label = 'Other' and (p_question ->> 'allowOther')::boolean then 'other' else (
    select c ->> 'id' from jsonb_array_elements(p_question -> 'choices') c where c ->> 'label' = p_label limit 1) end
$$;

-- Mirrors one intake submission into survey_responses and survey_answers (version 1, source
-- intake_form). Answers are stored as labels there, so each label is mapped back to its choice id; a
-- label that matches no choice is kept as Other text. Safe to run again: a retried submission
-- replaces its answers.
create function public.survey_mirror_intake(p_submission_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  s public.intake_submissions;
  v public.survey_versions;
  qs jsonb;
  rid uuid;
  q jsonb;
  a jsonb;
  ids text[];
  unknown text[];
  other text;
  val jsonb;
  pick text;
begin
  select * into s from public.intake_submissions where submission_id = p_submission_id;
  if not found then return; end if;
  select v2.* into v from public.survey_versions v2 join public.surveys sv on sv.id = v2.survey_id
  where sv.slug = 'community' and v2.number = 1;
  qs := v.questions;
  a := coalesce(s.answers, '{}'::jsonb);

  insert into public.survey_responses (survey_id, person_id, email, first_name, last_name, version_id, source,
                                       intake_submission_id, started_at, last_activity_at, completed_at)
  values (v.survey_id, (select p.id from public.people p where p.email = lower(btrim(s.email)) order by p.created_at, p.id limit 1),
          lower(s.email),
          s.first_name, s.last_name, v.id, 'intake_form', s.submission_id, s.created_at, s.updated_at, s.created_at)
  on conflict (intake_submission_id) do update
    set person_id = excluded.person_id, email = excluded.email, first_name = excluded.first_name,
        last_name = excluded.last_name, last_activity_at = excluded.last_activity_at
  returning id into rid;

  delete from public.survey_answers where response_id = rid;

  for q in select value from jsonb_array_elements(qs) loop
    val := null;
    ids := '{}';
    unknown := '{}';
    if q ->> 'id' = '00000000-0000-4000-8000-00000000a001' then
      -- [{rank, topic}] in any order; ranked by rank.
      if jsonb_typeof(a -> 'topics') = 'array' then
        for pick in
          select case when jsonb_typeof(t) = 'object' then t ->> 'topic' else t #>> '{}' end
          from jsonb_array_elements(a -> 'topics') with ordinality x(t, n)
          -- A rank that isn't a number (a hand-edited row) falls back to the stored order.
          order by case when jsonb_typeof(t -> 'rank') = 'number' then (t ->> 'rank')::numeric else n end, n
        loop
          if public.survey_intake_choice(q, pick) is not null then
            ids := ids || public.survey_intake_choice(q, pick);
          elsif btrim(coalesce(pick, '')) <> '' then
            unknown := unknown || pick;
            if not ('other' = any (ids)) then ids := ids || 'other'::text; end if;
          end if;
        end loop;
      end if;
      other := btrim(concat_ws('; ', nullif(btrim(coalesce(a ->> 'topicsOther', '')), ''), nullif(array_to_string(unknown, '; '), '')));
      if other <> '' and not ('other' = any (ids)) then ids := ids || 'other'::text; end if;
      if cardinality(ids) > 0 then
        val := jsonb_build_object('kind', 'rank', 'ranked', to_jsonb(ids));
        if other <> '' then val := val || jsonb_build_object('other', other); end if;
      end if;
    elsif q ->> 'id' = '00000000-0000-4000-8000-00000000a002' then
      if jsonb_typeof(a -> 'ways') = 'array' then
        for pick in select x from jsonb_array_elements_text(a -> 'ways') x loop
          if public.survey_intake_choice(q, pick) is not null then
            if not (public.survey_intake_choice(q, pick) = any (ids)) then ids := ids || public.survey_intake_choice(q, pick); end if;
          elsif btrim(pick) <> '' then
            unknown := unknown || pick;
          end if;
        end loop;
      end if;
      other := btrim(concat_ws('; ', nullif(btrim(coalesce(a ->> 'waysOther', '')), ''), nullif(array_to_string(unknown, '; '), '')));
      if other <> '' and not ('other' = any (ids)) then ids := ids || 'other'::text; end if;
      if cardinality(ids) > 0 then
        val := jsonb_build_object('kind', 'choices', 'choices', to_jsonb(ids));
        if other <> '' then val := val || jsonb_build_object('other', other); end if;
      end if;
    elsif q ->> 'id' in ('00000000-0000-4000-8000-00000000a003', '00000000-0000-4000-8000-00000000a004') then
      pick := btrim(coalesce(case when q ->> 'id' = '00000000-0000-4000-8000-00000000a003'
                                  then a ->> 'location' else a ->> 'timeAvailable' end, ''));
      other := case when q ->> 'id' = '00000000-0000-4000-8000-00000000a003'
                    then btrim(coalesce(a ->> 'locationOther', '')) else '' end;
      if other <> '' then
        -- The first form's "Other" for location, with what they typed.
        val := jsonb_build_object('kind', 'choice', 'choice', 'other', 'other', left(other, 300));
        ids := array['other'];
      elsif pick <> '' then
        -- An answer the question doesn't offer any more (the first form had "Other" for location).
        val := case when public.survey_intake_choice(q, pick) is not null
                    then jsonb_build_object('kind', 'choice', 'choice', public.survey_intake_choice(q, pick))
                    else jsonb_build_object('kind', 'choice', 'choice', 'other', 'other', left(pick, 300)) end;
        ids := array[val ->> 'choice'];
      end if;
    elsif q ->> 'id' = '00000000-0000-4000-8000-00000000a005' then
      if btrim(coalesce(a ->> 'hopes', '')) <> '' then
        val := jsonb_build_object('kind', 'text', 'text', left(a ->> 'hopes', 2000));
      end if;
    end if;

    insert into public.survey_answers (response_id, question_id, value, labels, answered_at)
    values (rid, (q ->> 'id')::uuid, val,
            coalesce((select jsonb_object_agg(i, coalesce(
              (select c ->> 'label' from jsonb_array_elements(q -> 'choices') c where c ->> 'id' = i), 'Other'))
              from unnest(ids) i), '{}'::jsonb),
            s.created_at);
  end loop;
end;
$$;

-- New and retried intake submissions show up in the survey without changing the form. A failure here
-- must never lose someone's submission, so it's logged and skipped.
create function public.survey_intake_submitted()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  begin
    perform public.survey_mirror_intake(new.submission_id);
  exception when others then
    raise warning 'survey_mirror_intake failed for %: %', new.submission_id, sqlerrm;
  end;
  return null;
end;
$$;

-- Every existing submission, one at a time: a row that can't be read (hand-edited, from an older form)
-- is logged and skipped instead of stopping the migration.
do $$
declare
  sub record;
  skipped integer := 0;
begin
  for sub in select submission_id from public.intake_submissions order by created_at, submission_id loop
    begin
      perform public.survey_mirror_intake(sub.submission_id);
    exception when others then
      skipped := skipped + 1;
      raise warning 'Skipped intake submission % in the survey backfill: %', sub.submission_id, sqlerrm;
    end;
  end loop;
  raise notice 'Survey backfill: % intake submissions skipped', skipped;
end;
$$;

-- Timing for the backfilled rows, from the intake form's page visits: the form attempt whose submit
-- visit carries the submission's address within 10 minutes of it. Each attempt goes to one
-- submission (the closest) and each submission takes one attempt (the closest). Each question step
-- becomes a question_viewed event, and an answered or skipped one with the step's visible time.
-- Attempts that never submitted have no response to attach to, so they're left out. New submissions
-- get none: their last visit can arrive after the submission.
insert into public.survey_events (response_id, question_id, kind, ms, at)
with pairs as (
  select r.id as response_id, pv0.person_id as attempt, abs(extract(epoch from pv0.created_at - s.created_at)) as gap
  from public.survey_responses r
  join public.intake_submissions s on s.submission_id = r.intake_submission_id
  join public.page_visits pv0 on pv0.key_id = lower(s.email) and pv0.left_via = 'submit'
    and pv0.created_at between s.created_at - interval '10 minutes' and s.created_at + interval '10 minutes'
  where r.source = 'intake_form'
),
closest_submission as (
  select distinct on (attempt) response_id, attempt, gap from pairs order by attempt, gap, response_id
),
matched as (
  select distinct on (response_id) response_id, attempt from closest_submission order by response_id, gap, attempt
)
select m.response_id, x.qid, k.kind, case when k.kind = 'question_viewed' then null else least(pv.active_ms, 2147483647)::integer end,
       pv.created_at - make_interval(secs => pv.total_ms / 1000.0) + case when k.kind = 'question_viewed' then interval '0' else make_interval(secs => pv.total_ms / 1000.0) end
from matched m
join public.page_visits pv on pv.person_id = m.attempt
cross join lateral (
  select case pv.page_key when 'topics' then '00000000-0000-4000-8000-00000000a001'
    when 'ways' then '00000000-0000-4000-8000-00000000a002' when 'location' then '00000000-0000-4000-8000-00000000a003'
    when 'time' then '00000000-0000-4000-8000-00000000a004' when 'hopes' then '00000000-0000-4000-8000-00000000a005' end::uuid as qid
) x
cross join lateral (
  select 'question_viewed' as kind
  union all
  select case pv.left_via when 'skip' then 'skipped' else 'answered' end
  where pv.left_via in ('next', 'submit', 'skip')
) k
where x.qid is not null;

-- Last, so the table isn't locked while the backfill runs.
create trigger survey_intake_submitted
  after insert or update on public.intake_submissions
  for each row execute function public.survey_intake_submitted();

-- ---------- editing (admins) ----------

create function public.community_survey_id()
returns uuid
language sql stable set search_path = ''
as $$ select id from public.surveys where slug = 'community' $$;

-- Autosave for the draft. New question ids are registered so answers can point at them. Returns the
-- time it was saved.
create function public.save_survey_draft(p_questions jsonb)
returns timestamptz
language plpgsql security definer set search_path = ''
as $$
declare
  sid uuid := public.community_survey_id();
  qs jsonb;
  saved timestamptz;
begin
  if not public.is_admin() then
    raise exception 'Only admins can edit the survey' using errcode = '42501';
  end if;
  -- One save (or publish) at a time, so two editors can't register one question id with two types.
  perform 1 from public.survey_drafts where survey_id = sid for update;
  perform public.survey_check_questions(sid, p_questions);
  qs := public.survey_normalize_questions(p_questions);

  -- A question that was never published can still change type: it has no answers yet.
  insert into public.survey_questions (id, survey_id, type)
  select (q ->> 'id')::uuid, sid, q ->> 'type' from jsonb_array_elements(qs) q
  on conflict (id) do update set type = excluded.type
    where public.survey_questions.type <> excluded.type;

  update public.survey_drafts
  set questions = qs, updated_at = now(), updated_by = public.current_person_id()
  where survey_id = sid
  returning updated_at into saved;
  return saved;
end;
$$;

-- Back to the latest published version.
create function public.discard_survey_draft()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  sid uuid := public.community_survey_id();
  latest public.survey_versions;
begin
  if not public.is_admin() then
    raise exception 'Only admins can edit the survey' using errcode = '42501';
  end if;
  select * into latest from public.survey_versions where survey_id = sid order by number desc limit 1;
  update public.survey_drafts
  set questions = coalesce(latest.questions, '[]'::jsonb), based_on = latest.number, updated_at = now(),
      updated_by = public.current_person_id()
  where survey_id = sid;
end;
$$;

-- The draft becomes the next version. Emails already sent keep the version they were sent with.
-- Raises 55000 when nothing changed since the latest version. Returns the new version's number.
create function public.publish_survey_draft()
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  sid uuid := public.community_survey_id();
  d public.survey_drafts;
  latest public.survey_versions;
  next_number integer;
begin
  if not public.is_admin() then
    raise exception 'Only admins can publish the survey' using errcode = '42501';
  end if;
  select * into d from public.survey_drafts where survey_id = sid for update;
  perform public.survey_check_questions(sid, d.questions);
  if jsonb_array_length(d.questions) = 0 then
    raise exception 'Add a question before publishing' using errcode = '22023';
  end if;
  -- Every question as registered: answers point at survey_questions, so its type must agree.
  if exists (
    select 1 from jsonb_array_elements(d.questions) x
    left join public.survey_questions sq on sq.id = (x ->> 'id')::uuid
    where sq.type is distinct from x ->> 'type'
  ) then
    raise exception 'A question''s type doesn''t match its saved type: save the draft again' using errcode = '22023';
  end if;
  select * into latest from public.survey_versions where survey_id = sid order by number desc limit 1;
  if latest.id is not null and latest.questions = d.questions then
    raise exception 'Nothing has changed since version %', latest.number using errcode = '55000';
  end if;
  next_number := coalesce(latest.number, 0) + 1;
  insert into public.survey_versions (survey_id, number, published_by, questions)
  values (sid, next_number, public.current_person_id(), d.questions);
  update public.survey_drafts set based_on = next_number where survey_id = sid;
  return next_number;
end;
$$;

-- ---------- sending ----------

-- The daily run calls this straight after prepare_due_sends (service role). Every send about to go out
-- whose message has the Community survey link chip gets its person's invite, pinned to the latest
-- published version. Invites are never deleted: an email recorded as failed may still have arrived,
-- and its link must keep working. Safe to run twice. Returns how many invites it made.
create function public.create_survey_invites()
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  sid uuid := public.community_survey_id();
  v_version uuid;
  s record;
  made integer := 0;
begin
  select v.id into v_version from public.survey_versions v where v.survey_id = sid order by v.number desc limit 1;
  if v_version is null then
    return 0;
  end if;

  for s in
    select es.id, es.person_id
    from public.email_sends es
    join public.automatic_emails e on e.id = es.automatic_email_id
    where es.status = 'sending'
      and not exists (select 1 from public.survey_invites i where i.send_id = es.id)
      and exists (
        select 1 from public.email_personalized_ids(coalesce(es.body_override, e.body)) f
        where f = 'community_survey_link')
    order by es.created_at
    for update of es skip locked
  loop
    insert into public.survey_invites (person_id, survey_id, version_id, send_id)
    values (s.person_id, sid, v_version, s.id)
    on conflict (send_id) do nothing;
    if found then made := made + 1; end if;
  end loop;
  return made;
end;
$$;

-- Which time this person was actually sent the survey: 1, 2, 3… by when each email went out. Null
-- for an invite whose email hasn't gone out (or never did), so a failed send leaves no gap.
create view public.survey_invite_nth as
select i.id as invite_id, n.nth
from public.survey_invites i
left join (
  select i2.id, row_number() over (partition by i2.person_id, i2.survey_id order by s.sent_at, i2.created_at, i2.id)::integer as nth
  from public.survey_invites i2
  join public.email_sends s on s.id = i2.send_id and s.status = 'sent'
) n on n.id = i.id;

-- The chip can go in any automatic email: every member can be sent a survey link.
create or replace function public.email_field_available(p_trigger text, p_id text)
returns boolean
language sql immutable set search_path = ''
as $$
  select case
    when p_id in ('first_name', 'last_name', 'full_name', 'email', 'join_date', 'community_survey_link') then true
    when p_id in ('referrer_first_name', 'referrer_last_name', 'referrer_full_name') then p_trigger = 'join_referral'
    when p_id in ('referred_first_name', 'referred_last_name', 'referred_full_name') then p_trigger in ('refers', 'referral_joins')
    else false
  end
$$;

-- As in 20261112000000_automatic_emails_editor, plus the survey link's token. Without an invite
-- (nothing published) the field is missing and the sender leaves the link out.
drop function public.email_deliveries();
create function public.email_deliveries()
returns table (
  send_id uuid,
  to_email text,
  subject text,
  subject_doc jsonb,
  body jsonb,
  fields jsonb,
  unsubscribe_token uuid
)
language sql stable security definer set search_path = ''
as $$
  select s.id, p.email, coalesce(s.subject_override, e.subject),
         case when s.subject_override is null then e.subject_doc else '{}'::jsonb end,
         coalesce(s.body_override, e.body),
         jsonb_strip_nulls(jsonb_build_object(
           'first_name', p.first_name,
           'last_name', p.last_name,
           'full_name', p.full_name,
           'email', p.email,
           'join_date', to_char(m.joined_at at time zone 'America/Toronto', 'FMMonth FMDD, YYYY'),
           'referrer_first_name', rr.first_name,
           'referrer_last_name', rr.last_name,
           'referrer_full_name', rr.full_name,
           'referred_first_name', coalesce(rd.first_name, ref.referred_first_name),
           'referred_last_name', coalesce(rd.last_name, ref.referred_last_name),
           'referred_full_name', coalesce(rd.full_name,
             nullif(concat_ws(' ', ref.referred_first_name, ref.referred_last_name), '')),
           'community_survey_link', si.token::text
         )),
         p.unsubscribe_token
  from public.email_sends s
  join public.automatic_emails e on e.id = s.automatic_email_id
  join public.email_occurrences o on o.id = s.occurrence_id
  join public.people p on p.id = s.person_id
  left join public.memberships m on m.person_id = p.id
  left join public.referrals joined_by on e.trigger = 'join_referral' and joined_by.referred_id = p.id
  left join public.people rr on rr.id = joined_by.referrer_id
  left join public.referrals ref on ref.id = (o.context ->> 'referral_id')::uuid
  left join public.people rd on rd.id = ref.referred_id
  left join public.survey_invites si on si.send_id = s.id
  where s.status = 'sending' and e.state = 'published'
  order by s.due_on, s.created_at
$$;

-- ---------- the survey page (anyone with the link) ----------

-- The invite behind a token, with whether it still works. closed: older than the link lifetime
-- (from when its email went out), or the person isn't a member any more.
create function public.survey_invite_by_token(p_token uuid)
returns table (invite_id uuid, person_id uuid, first_name text, version_id uuid, response_id uuid,
               finished boolean, closed boolean)
language sql stable security definer set search_path = ''
as $$
  select i.id, i.person_id, nullif(btrim(p.first_name), ''), i.version_id, r.id, r.completed_at is not null,
         coalesce(es.sent_at, i.created_at) + public.survey_link_lifetime() < now()
           or not exists (select 1 from public.memberships m where m.person_id = i.person_id)
  from public.survey_invites i
  join public.people p on p.id = i.person_id
  left join public.email_sends es on es.id = i.send_id
  left join public.survey_responses r on r.invite_id = i.id
  where i.token = p_token
$$;

-- Raises unless the link can take answers: P0002 unknown link, 55000 finished or closed, 54000 more
-- than 120 writes in a minute on this link (a script, not a person). Locks the invite first, so one person's
-- writes queue and the checks see the latest state.
create function public.survey_assert_writable(p_token uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  inv record;
  writes integer;
begin
  perform 1 from public.survey_invites where token = p_token for update;
  select * into inv from public.survey_invite_by_token(p_token);
  if inv.invite_id is null then
    raise exception 'This survey link doesn''t exist' using errcode = 'P0002';
  end if;
  if inv.finished then
    raise exception 'finished' using errcode = '55000';
  end if;
  if inv.closed then
    raise exception 'closed' using errcode = '55000';
  end if;
  -- Every write counts, an unchanged re-save too. Refused writes roll back, so the count stays at the
  -- limit until the minute is up.
  update public.survey_invites set
    rate_count = case when rate_window_at > now() - interval '1 minute' then rate_count + 1 else 1 end,
    rate_window_at = case when rate_window_at > now() - interval '1 minute' then rate_window_at else now() end
  where id = inv.invite_id
  returning rate_count into writes;
  if writes > 120 then
    raise exception 'Too many saves at once' using errcode = '54000';
  end if;
end;
$$;

-- An answer as the admin screens and the page read it (Answer in model.ts).
create function public.survey_answer_json(a public.survey_answers)
returns jsonb
language sql immutable set search_path = ''
as $$
  select jsonb_build_object('questionId', a.question_id, 'value', a.value, 'labels', a.labels, 'answeredAt', a.answered_at)
$$;

create function public.survey_version_json(v public.survey_versions)
returns jsonb
language sql immutable set search_path = ''
as $$
  select jsonb_build_object('id', v.id, 'number', v.number, 'publishedAt', v.published_at, 'questions', v.questions)
$$;

-- What the page shows for a link (InviteState in model.ts). Only this person's first name, their
-- version and their own answers; never their email. Opening an open link is recorded once per 10
-- minutes.
create function public.survey_open(p_token uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  inv record;
begin
  select * into inv from public.survey_invite_by_token(p_token);
  if inv.invite_id is null then
    return jsonb_build_object('status', 'not_found');
  end if;
  if inv.finished then
    return jsonb_build_object('status', 'finished', 'firstName', inv.first_name);
  end if;
  if inv.closed then
    return jsonb_build_object('status', 'closed', 'firstName', inv.first_name);
  end if;

  if not exists (
    select 1 from public.survey_events e
    where e.invite_id = inv.invite_id and e.kind = 'link_opened' and e.at > now() - interval '10 minutes'
  ) and (select count(*) from public.survey_events e
         where e.invite_id = inv.invite_id and e.at > now() - interval '1 minute') < 120 then
    insert into public.survey_events (invite_id, kind) values (inv.invite_id, 'link_opened');
  end if;

  return jsonb_build_object(
    'status', 'open',
    'firstName', inv.first_name,
    'version', (select public.survey_version_json(v) from public.survey_versions v where v.id = inv.version_id),
    'answers', coalesce((
      select jsonb_agg(public.survey_answer_json(a) order by a.answered_at)
      from public.survey_answers a where a.response_id = inv.response_id), '[]'::jsonb));
end;
$$;

-- Saves one answer (p_value null = skip). The first one starts the response. Saving the same answer
-- again changes nothing. p_ms: time on the question, from the page.
create function public.survey_save_answer(p_token uuid, p_question_id uuid, p_value jsonb, p_ms integer)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  inv record;
  q jsonb;
  v_labels jsonb;
  v_value jsonb := case when jsonb_typeof(p_value) = 'null' then null else p_value end;
  rid uuid;
  before public.survey_answers;
begin
  perform public.survey_assert_writable(p_token);
  select * into inv from public.survey_invite_by_token(p_token);
  select x into q from public.survey_versions v, jsonb_array_elements(v.questions) x
  where v.id = inv.version_id and (x ->> 'id')::uuid = p_question_id;
  if q is null then
    raise exception 'This question isn''t in this survey' using errcode = '22023';
  end if;
  v_labels := public.survey_check_answer(q, v_value);

  insert into public.survey_responses (survey_id, invite_id, person_id, version_id, source)
  select i.survey_id, i.id, i.person_id, i.version_id, 'email' from public.survey_invites i where i.id = inv.invite_id
  on conflict (invite_id) do update set last_activity_at = now()
  returning id into rid;

  select * into before from public.survey_answers where response_id = rid and question_id = p_question_id;
  if before.response_id is not null and before.value is not distinct from v_value then
    return;
  end if;

  insert into public.survey_answers (response_id, question_id, value, labels)
  values (rid, p_question_id, v_value, v_labels)
  on conflict (response_id, question_id) do update
    set value = excluded.value, labels = excluded.labels, answered_at = now();

  insert into public.survey_events (invite_id, response_id, question_id, kind, ms)
  values (inv.invite_id, rid, p_question_id, case when v_value is null then 'skipped' else 'answered' end,
          case when p_ms between 0 and 86400000 then p_ms end);
end;
$$;

-- The page showed a question. Feeds "reached" and "left here".
create function public.survey_view_question(p_token uuid, p_question_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  inv record;
begin
  perform public.survey_assert_writable(p_token);
  select * into inv from public.survey_invite_by_token(p_token);
  if not exists (
    select 1 from public.survey_versions v, jsonb_array_elements(v.questions) x
    where v.id = inv.version_id and (x ->> 'id')::uuid = p_question_id
  ) then
    raise exception 'This question isn''t in this survey' using errcode = '22023';
  end if;
  -- The same question again within 5 seconds is the page re-rendering, not a new view.
  if not exists (
    select 1 from public.survey_events e
    where e.invite_id = inv.invite_id and e.kind = 'question_viewed' and e.question_id = p_question_id
      and e.at > now() - interval '5 seconds'
  ) then
    insert into public.survey_events (invite_id, response_id, question_id, kind)
    values (inv.invite_id, inv.response_id, p_question_id, 'question_viewed');
  end if;
  update public.survey_responses set last_activity_at = now() where id = inv.response_id;
end;
$$;

-- Finishes the response. Raises 22023 'unanswered:<id>,<id>' while a required question has no answer.
-- Finishing again changes nothing.
create function public.survey_finish(p_token uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  inv record;
  missing text;
  rid uuid;
begin
  -- Checked after taking the lock, so a second finish that waited behind the first succeeds too.
  perform 1 from public.survey_invites where token = p_token for update;
  select * into inv from public.survey_invite_by_token(p_token);
  if inv.invite_id is not null and inv.finished then
    return;
  end if;
  perform public.survey_assert_writable(p_token);
  select * into inv from public.survey_invite_by_token(p_token);

  select string_agg(x ->> 'id', ',' order by n) into missing
  from public.survey_versions v, jsonb_array_elements(v.questions) with ordinality as qs(x, n)
  where v.id = inv.version_id and (x ->> 'required')::boolean
    and not exists (select 1 from public.survey_answers a
                    where a.response_id = inv.response_id and a.question_id = (x ->> 'id')::uuid and a.value is not null);
  if missing is not null then
    raise exception 'unanswered:%', missing using errcode = '22023';
  end if;

  -- Every question optional and all left blank: still a finished response.
  insert into public.survey_responses (survey_id, invite_id, person_id, version_id, source)
  select i.survey_id, i.id, i.person_id, i.version_id, 'email' from public.survey_invites i where i.id = inv.invite_id
  on conflict (invite_id) do update set last_activity_at = now()
  returning id into rid;
  update public.survey_responses set completed_at = now(), last_activity_at = now() where id = rid;
  insert into public.survey_events (invite_id, response_id, kind) values (inv.invite_id, rid, 'finished');
end;
$$;

-- ---------- insights (admins) ----------

-- When a period starts: 30d, 90d, 12m or all (null).
create function public.survey_period_start(p_period text, p_at timestamptz default now())
returns timestamptz
language plpgsql stable set search_path = ''
as $$
begin
  return case coalesce(p_period, 'all')
    when '30d' then p_at - interval '30 days'
    when '90d' then p_at - interval '90 days'
    when '12m' then p_at - interval '12 months'
    when 'all' then null
    else null end;
end;
$$;

create function public.survey_check_period(p_period text)
returns void
language plpgsql immutable set search_path = ''
as $$
begin
  if coalesce(p_period, 'all') not in ('30d', '90d', '12m', 'all') then
    raise exception 'Unknown period %', p_period using errcode = '22023';
  end if;
end;
$$;

-- Responses started in [p_from, p_to), of one version (null = all), by people with a tag (null = everyone).
create function public.survey_scope(p_from timestamptz, p_to timestamptz, p_version integer, p_tag uuid)
returns uuid[]
language sql stable set search_path = ''
as $$
  select coalesce(array_agg(r.id), '{}')
  from public.survey_responses r
  join public.survey_versions v on v.id = r.version_id
  where r.survey_id = public.community_survey_id()
    and (p_from is null or r.started_at >= p_from)
    and (p_to is null or r.started_at < p_to)
    and (p_version is null or v.number = p_version)
    and (p_tag is null or exists (select 1 from public.member_tags t where t.person_id = r.person_id and t.tag_id = p_tag))
$$;

-- Every event that belongs to these responses, with its response.
create function public.survey_response_events(p_ids uuid[])
returns table (response_id uuid, question_id uuid, kind text, ms integer, at timestamptz, id bigint)
language sql stable set search_path = ''
as $$
  select r.id, e.question_id, e.kind, e.ms, e.at, e.id
  from public.survey_responses r join public.survey_events e on e.invite_id = r.invite_id
  where r.id = any (p_ids)
  union all
  select r.id, e.question_id, e.kind, e.ms, e.at, e.id
  from public.survey_responses r join public.survey_events e on e.response_id = r.id and e.invite_id is null
  where r.id = any (p_ids)
$$;

-- Where an unfinished response stopped: the last question seen, or the last answered when the page
-- recorded no views (backfilled rows).
create function public.survey_stopped_question(p_response_id uuid)
returns uuid
language sql stable set search_path = ''
as $$
  select coalesce(
    (select e.question_id from public.survey_response_events(array[p_response_id]) e
     where e.kind = 'question_viewed' order by e.at desc, e.id desc limit 1),
    (select a.question_id from public.survey_answers a where a.response_id = p_response_id
     order by a.answered_at desc limit 1))
  from public.survey_responses r where r.id = p_response_id and r.completed_at is null
$$;

-- QuestionHealth (model.ts) by question id, for these responses.
create function public.survey_health(p_ids uuid[])
returns jsonb
language sql stable set search_path = ''
as $$
  with ev as (
    select * from public.survey_response_events(p_ids)
  ),
  qids as (
    select distinct (x ->> 'id')::uuid as qid
    from public.survey_responses r join public.survey_versions v on v.id = r.version_id,
         jsonb_array_elements(v.questions) x
    where r.id = any (p_ids)
  ),
  reached as (
    select question_id as qid, response_id from ev where kind = 'question_viewed' and question_id is not null
    union
    select a.question_id, a.response_id from public.survey_answers a where a.response_id = any (p_ids)
  ),
  stopped as (
    select public.survey_stopped_question(r.id) as qid
    from public.survey_responses r where r.id = any (p_ids) and r.completed_at is null
  ),
  times as (
    -- The first answer to each question, per response; dropped below when the page sent no time.
    select distinct on (response_id, question_id) question_id as qid, ms
    from ev where kind = 'answered'
    order by response_id, question_id, at, id
  )
  select coalesce(jsonb_object_agg(q.qid, jsonb_build_object(
    'reached', (select count(distinct response_id) from reached x where x.qid = q.qid),
    'answered', (select count(*) from public.survey_answers a where a.response_id = any (p_ids) and a.question_id = q.qid and a.value is not null),
    'skipped', (select count(*) from public.survey_answers a where a.response_id = any (p_ids) and a.question_id = q.qid and a.value is null),
    'leftHere', (select count(*) from stopped s where s.qid = q.qid),
    'medianSeconds', (
      select case when count(*) >= public.survey_min_group()
                  then round((percentile_cont(0.5) within group (order by t.ms) / 1000.0)::numeric, 1) end
      from times t where t.qid = q.qid and t.ms is not null and t.ms <= 1800000)
  )), '{}'::jsonb)
  from qids q
$$;

-- What people answer (AnswersInsights in model.ts): the completion headline and, per question, its
-- health, choice counts, average ranks and typed text. Period = when responses started.
create function public.survey_answers_insights(p_period text, p_version integer, p_tag uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  sid uuid := public.community_survey_id();
  from_at timestamptz;
  ids uuid[];
  prev_ids uuid[];
  v_started integer;
  v_finished integer;
  prev_started integer;
  prev_finished integer;
  latest jsonb;
  v_health jsonb;
  v_questions jsonb := '[]';
  q record;
  insight jsonb;
  choice_list jsonb;
begin
  if not public.is_admin() then
    raise exception 'Only admins can read survey insights' using errcode = '42501';
  end if;
  perform public.survey_check_period(p_period);
  from_at := public.survey_period_start(p_period);
  ids := public.survey_scope(from_at, null, p_version, p_tag);
  v_started := cardinality(ids);
  select count(*) into v_finished from public.survey_responses where id = any (ids) and completed_at is not null;
  if from_at is not null then
    prev_ids := public.survey_scope(from_at - (now() - from_at), from_at, p_version, p_tag);
    prev_started := cardinality(prev_ids);
    select count(*) into prev_finished from public.survey_responses where id = any (prev_ids) and completed_at is not null;
  end if;

  select v.questions into latest from public.survey_versions v where v.survey_id = sid order by v.number desc limit 1;
  v_health := public.survey_health(ids);

  -- Every question of the versions in view, newest wording first; questions no longer asked last.
  for q in
    select distinct on (qid) qid, question, number, pos,
      (select array_agg(v2.number order by v2.number) from public.survey_versions v2, jsonb_array_elements(v2.questions) y
       where v2.survey_id = sid and (y ->> 'id')::uuid = qid) as versions
    from (
      select (x ->> 'id')::uuid as qid, x as question, v.number, n as pos
      from public.survey_versions v, jsonb_array_elements(v.questions) with ordinality as qs(x, n)
      where v.survey_id = sid and (p_version is null or v.number = p_version)
    ) all_q
    order by qid, number desc
  loop
    insight := jsonb_build_object(
      'question', q.question,
      'versions', to_jsonb(q.versions),
      'health', coalesce(v_health -> q.qid::text,
        jsonb_build_object('reached', 0, 'answered', 0, 'skipped', 0, 'leftHere', 0, 'medianSeconds', null)));

    if q.question ->> 'type' in ('single_choice', 'multi_choice', 'ranking') then
      -- Choices: the question's own, in order, then any only older versions or answers have; Other last.
      with offered as (
        select c ->> 'id' as id, c ->> 'label' as label, v.number, n
        from public.survey_versions v, jsonb_array_elements(v.questions) x, jsonb_array_elements(x -> 'choices') with ordinality as cs(c, n)
        where v.survey_id = sid and (x ->> 'id')::uuid = q.qid and (p_version is null or v.number = p_version)
      ),
      picks as (
        select a.response_id, p.id, p.pos, a.labels ->> p.id as label
        from public.survey_answers a
        cross join lateral (
          select x as id, n as pos from jsonb_array_elements_text(case a.value ->> 'kind'
            when 'choice' then jsonb_build_array(a.value -> 'choice')
            when 'choices' then a.value -> 'choices'
            when 'rank' then a.value -> 'ranked' end) with ordinality as l(x, n)
        ) p
        where a.response_id = any (ids) and a.question_id = q.qid and a.value is not null
      ),
      ids_all as (
        select id from offered union select id from picks
        -- Other once the question offers it, or someone picked it in an older version.
        union select 'other' where (q.question ->> 'allowOther')::boolean
      ),
      described as (
        select i.id,
          case when i.id = 'other' then 'Other' else coalesce(
            (select o.label from offered o where o.id = i.id order by o.number desc limit 1),
            (select p.label from picks p where p.id = i.id and p.label is not null limit 1), i.id) end as label,
          not exists (
            select 1 from jsonb_array_elements(latest) lx, jsonb_array_elements(lx -> 'choices') lc
            where (lx ->> 'id')::uuid = q.qid and lc ->> 'id' = i.id)
            and not (i.id = 'other' and exists (
              select 1 from jsonb_array_elements(latest) lx where (lx ->> 'id')::uuid = q.qid and (lx ->> 'allowOther')::boolean)) as retired,
          (select count(distinct p.response_id) from picks p where p.id = i.id) as count,
          (select avg(p.pos) from picks p where p.id = i.id) as avg_pos,
          coalesce((select qc.n from jsonb_array_elements(q.question -> 'choices') with ordinality as qc(item, n) where qc.item ->> 'id' = i.id), 1000) as ord
        from ids_all i
      )
      select case when q.question ->> 'type' = 'ranking' then
          coalesce(jsonb_agg(jsonb_build_object('choiceId', d.id, 'label', d.label,
            'averageRank', case when d.count >= public.survey_min_group() then round(d.avg_pos, 2) end,
            'rankedBy', d.count, 'retired', d.retired) order by d.id = 'other', d.ord, d.count desc, d.label), '[]'::jsonb)
        else
          coalesce(jsonb_agg(jsonb_build_object('choiceId', d.id, 'label', d.label, 'count', d.count, 'retired', d.retired)
            order by d.id = 'other', d.ord, d.count desc, d.label), '[]'::jsonb)
        end
      into choice_list
      from described d;

      insight := insight || case when q.question ->> 'type' = 'ranking'
        then jsonb_build_object('ranks', choice_list) else jsonb_build_object('choices', choice_list) end;
    end if;

    -- Typed text: the answer itself, or what was written for Other. Newest 500.
    insight := insight || jsonb_build_object('texts', coalesce((
      select jsonb_agg(t order by t ->> 'answeredAt' desc) from (
        select jsonb_build_object(
          'responseId', a.response_id,
          'personName', coalesce(nullif(btrim(p.full_name), ''), nullif(concat_ws(' ', r.first_name, r.last_name), ''), coalesce(p.email, r.email)),
          'text', coalesce(a.value ->> 'text', a.value ->> 'other'),
          'answeredAt', a.answered_at) as t
        from public.survey_answers a
        join public.survey_responses r on r.id = a.response_id
        left join public.people p on p.id = r.person_id
        where a.response_id = any (ids) and a.question_id = q.qid
          and btrim(coalesce(a.value ->> 'text', a.value ->> 'other', '')) <> ''
        order by a.answered_at desc
        limit 500
      ) texts), '[]'::jsonb));

    v_questions := v_questions || jsonb_build_array(insight || jsonb_build_object('_order', jsonb_build_array(q.number, q.pos)));
  end loop;

  select coalesce(jsonb_agg(x - '_order' order by (x -> '_order' ->> 0)::int desc, (x -> '_order' ->> 1)::int), '[]'::jsonb)
  into v_questions from jsonb_array_elements(v_questions) x;

  return jsonb_build_object(
    'headline', jsonb_build_object(
      'completionRate', case when v_started >= public.survey_min_group() then round(v_finished::numeric / v_started, 4) end,
      'previousRate', case when prev_started >= public.survey_min_group() then round(prev_finished::numeric / prev_started, 4) end,
      'started', v_started,
      'finished', v_finished),
    'questions', v_questions);
end;
$$;

-- When to send (SendsInsights in model.ts): sent -> opened -> started -> finished, in total, per send
-- (email and day), by nth invite, by weekday and hour sent (Waterloo Region time) and by how long the
-- person had been a member. Period = when the email went out. Only emails that were sent count.
create function public.survey_sends_insights(p_period text, p_version integer, p_tag uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  from_at timestamptz;
begin
  if not public.is_admin() then
    raise exception 'Only admins can read survey insights' using errcode = '42501';
  end if;
  perform public.survey_check_period(p_period);
  from_at := public.survey_period_start(p_period);

  return (
    with inv as (
      select i.id, nn.nth, s.sent_at, (s.sent_at at time zone 'America/Toronto') as local_at,
        s.automatic_email_id, e.name as email_name, v.number as version_number, m.joined_at,
        exists (select 1 from public.survey_events ev where ev.invite_id = i.id and ev.kind = 'link_opened') as opened,
        r.id is not null as started,
        r.completed_at is not null as finished
      from public.survey_invites i
      join public.email_sends s on s.id = i.send_id and s.status = 'sent'
      join public.survey_invite_nth nn on nn.invite_id = i.id
      join public.automatic_emails e on e.id = s.automatic_email_id
      join public.survey_versions v on v.id = i.version_id
      left join public.survey_responses r on r.invite_id = i.id
      left join public.memberships m on m.person_id = i.person_id
      where i.survey_id = public.community_survey_id()
        and (from_at is null or s.sent_at >= from_at)
        and (p_version is null or v.number = p_version)
        and (p_tag is null or exists (select 1 from public.member_tags t where t.person_id = i.person_id and t.tag_id = p_tag))
    ),
    tenure as (
      select inv.*, case
        when joined_at is null then null
        when sent_at < joined_at + interval '1 month' then 1
        when sent_at < joined_at + interval '6 months' then 2
        when sent_at < joined_at + interval '12 months' then 3
        else 4 end as bucket
      from inv
    )
    select jsonb_build_object(
      'total', (select jsonb_build_object('sent', count(*), 'opened', count(*) filter (where opened),
                 'started', count(*) filter (where started), 'finished', count(*) filter (where finished)) from inv),
      'sends', coalesce((
        select jsonb_agg(g order by g ->> 'sentOn' desc, g ->> 'emailName') from (
          select jsonb_build_object('id', automatic_email_id || ':' || local_at::date || ':' || version_number,
            'emailName', email_name, 'sentOn', local_at::date, 'versionNumber', version_number,
            'sent', count(*), 'opened', count(*) filter (where opened),
            'started', count(*) filter (where started), 'finished', count(*) filter (where finished)) as g
          from inv group by automatic_email_id, email_name, local_at::date, version_number
        ) sends), '[]'::jsonb),
      'byNth', coalesce((
        select jsonb_agg(g order by (g ->> 'nth')::int) from (
          select jsonb_build_object('nth', nth, 'sent', count(*), 'opened', count(*) filter (where opened),
            'started', count(*) filter (where started), 'finished', count(*) filter (where finished)) as g
          from inv group by nth
        ) n), '[]'::jsonb),
      'byWeekday', coalesce((
        select jsonb_agg(g order by d) from (
          select extract(isodow from local_at) as d,
            jsonb_build_object('label', trim(to_char(local_at, 'FMDay')), 'sent', count(*), 'opened', count(*) filter (where opened),
              'started', count(*) filter (where started), 'finished', count(*) filter (where finished)) as g
          from inv group by extract(isodow from local_at), trim(to_char(local_at, 'FMDay'))
        ) w), '[]'::jsonb),
      'byHour', coalesce((
        select jsonb_agg(g order by h) from (
          select extract(hour from local_at) as h,
            jsonb_build_object('label', case when extract(hour from local_at) = 0 then '12 am'
                when extract(hour from local_at) < 12 then extract(hour from local_at)::int || ' am'
                when extract(hour from local_at) = 12 then '12 pm'
                else (extract(hour from local_at)::int - 12) || ' pm' end,
              'sent', count(*), 'opened', count(*) filter (where opened),
              'started', count(*) filter (where started), 'finished', count(*) filter (where finished)) as g
          from inv group by extract(hour from local_at)
        ) hr), '[]'::jsonb),
      'byTenure', coalesce((
        select jsonb_agg(g order by bucket) from (
          select bucket, jsonb_build_object('label', case bucket when 1 then 'First month' when 2 then '1 to 6 months'
                when 3 then '6 to 12 months' else 'Over a year' end,
              'sent', count(*), 'opened', count(*) filter (where opened),
              'started', count(*) filter (where started), 'finished', count(*) filter (where finished)) as g
          from tenure where bucket is not null group by bucket
        ) t), '[]'::jsonb)
    )
  );
end;
$$;

-- QuestionHealth by question id across every response, for the editor.
create function public.survey_question_health()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can read survey insights' using errcode = '42501';
  end if;
  return public.survey_health(public.survey_scope(null, null, null, null));
end;
$$;

-- What the Questions tab needs (EditorData in model.ts). inProgress: links sent, not finished, still
-- open; they keep the version they were sent with.
create function public.survey_editor()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  sid uuid := public.community_survey_id();
begin
  if not public.is_admin() then
    raise exception 'Only admins can edit the survey' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'draft', (select jsonb_build_object('questions', d.questions, 'basedOn', d.based_on, 'updatedAt', d.updated_at)
              from public.survey_drafts d where d.survey_id = sid),
    'published', (select public.survey_version_json(v) from public.survey_versions v
                  where v.survey_id = sid order by v.number desc limit 1),
    'health', public.survey_question_health(),
    'inProgress', (
      select count(*) from public.survey_invites i
      join public.email_sends s on s.id = i.send_id and s.status = 'sent'
      left join public.survey_responses r on r.invite_id = i.id
      where i.survey_id = sid and r.completed_at is null
        and s.sent_at + public.survey_link_lifetime() >= now()
        and exists (select 1 from public.memberships m where m.person_id = i.person_id)));
end;
$$;

-- One response as the admin screens show it: ResponseSummary, or ResponseDetail with p_detail.
create function public.survey_response_json(p_id uuid, p_detail boolean)
returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'id', r.id,
    'personId', r.person_id,
    'name', coalesce(nullif(btrim(p.full_name), ''), nullif(concat_ws(' ', r.first_name, r.last_name), ''), coalesce(p.email, r.email)),
    'email', coalesce(p.email, r.email),
    'source', r.source,
    'versionNumber', v.number,
    'nth', nn.nth,
    'emailName', e.name,
    'sentAt', s.sent_at,
    'startedAt', r.started_at,
    'lastActivityAt', r.last_activity_at,
    'completedAt', r.completed_at,
    'answeredCount', (select count(*) from public.survey_answers a where a.response_id = r.id and a.value is not null),
    'questionCount', jsonb_array_length(v.questions),
    'stoppedAt', (select n from jsonb_array_elements(v.questions) with ordinality as qs(x, n)
                  where (x ->> 'id')::uuid = public.survey_stopped_question(r.id))
  ) || case when p_detail then jsonb_build_object(
    'questions', v.questions,
    'answers', coalesce((select jsonb_agg(public.survey_answer_json(a) order by qn.n)
                         from public.survey_answers a
                         left join lateral (select n from jsonb_array_elements(v.questions) with ordinality as qs(x, n)
                                            where (x ->> 'id')::uuid = a.question_id) qn on true
                         where a.response_id = r.id), '[]'::jsonb)) else '{}'::jsonb end
  from public.survey_responses r
  join public.survey_versions v on v.id = r.version_id
  left join public.people p on p.id = r.person_id
  left join public.survey_invites i on i.id = r.invite_id
  left join public.survey_invite_nth nn on nn.invite_id = i.id
  left join public.email_sends s on s.id = i.send_id
  left join public.automatic_emails e on e.id = s.automatic_email_id
  where r.id = p_id
$$;

-- The Responses tab: one page of ResponseSummary, newest activity first, and how many match.
-- p_question: answered it (not skipped); with p_choice, picked that choice. p_left_at: unfinished and
-- stopped there.
create function public.survey_responses_list(
  p_period text, p_version integer, p_tag uuid, p_status text, p_question uuid, p_choice text,
  p_left_at uuid, p_nth integer, p_limit integer, p_offset integer
)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  ids uuid[];
begin
  if not public.is_admin() then
    raise exception 'Only admins can read survey responses' using errcode = '42501';
  end if;
  perform public.survey_check_period(p_period);
  select coalesce(array_agg(r.id order by r.last_activity_at desc, r.id), '{}') into ids
  from public.survey_responses r
  left join public.survey_invite_nth nn on nn.invite_id = r.invite_id
  where r.id = any (public.survey_scope(public.survey_period_start(p_period), null, p_version, p_tag))
    and (p_status is null or (p_status = 'finished') = (r.completed_at is not null))
    and (p_nth is null or nn.nth = p_nth)
    and (p_question is null or exists (
      select 1 from public.survey_answers a
      where a.response_id = r.id and a.question_id = p_question and a.value is not null
        and (p_choice is null or a.value ->> 'choice' = p_choice
             or coalesce(a.value -> 'choices', a.value -> 'ranked', '[]'::jsonb) ? p_choice)))
    and (p_left_at is null or public.survey_stopped_question(r.id) = p_left_at);

  return jsonb_build_object(
    'total', cardinality(ids),
    'rows', coalesce((
      select jsonb_agg(public.survey_response_json(x, false) order by n)
      from unnest(ids) with ordinality as page(x, n)
      where n > greatest(coalesce(p_offset, 0), 0) and n <= greatest(coalesce(p_offset, 0), 0) + least(greatest(coalesce(p_limit, 50), 1), 200)
    ), '[]'::jsonb));
end;
$$;

-- One response with its questions and answers, or null.
create function public.survey_response(p_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can read survey responses' using errcode = '42501';
  end if;
  return public.survey_response_json(p_id, true);
end;
$$;

-- Every response one person gave, newest first, for their panel in People.
create function public.survey_person_responses(p_person_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can read survey responses' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(public.survey_response_json(r.id, true) order by r.started_at desc)
    from public.survey_responses r where r.person_id = p_person_id), '[]'::jsonb);
end;
$$;

-- ---------- access ----------

-- Admins, checked again inside each.
revoke execute on function
  public.save_survey_draft(jsonb),
  public.discard_survey_draft(),
  public.publish_survey_draft(),
  public.survey_answers_insights(text, integer, uuid),
  public.survey_sends_insights(text, integer, uuid),
  public.survey_question_health(),
  public.survey_editor(),
  public.survey_responses_list(text, integer, uuid, text, uuid, text, uuid, integer, integer, integer),
  public.survey_response(uuid),
  public.survey_person_responses(uuid)
from public, anon, authenticated;
grant execute on function
  public.save_survey_draft(jsonb),
  public.discard_survey_draft(),
  public.publish_survey_draft(),
  public.survey_answers_insights(text, integer, uuid),
  public.survey_sends_insights(text, integer, uuid),
  public.survey_question_health(),
  public.survey_editor(),
  public.survey_responses_list(text, integer, uuid, text, uuid, text, uuid, integer, integer, integer),
  public.survey_response(uuid),
  public.survey_person_responses(uuid)
to authenticated;

-- The survey page works without signing in; the token is the proof.
revoke execute on function
  public.survey_open(uuid),
  public.survey_save_answer(uuid, uuid, jsonb, integer),
  public.survey_view_question(uuid, uuid),
  public.survey_finish(uuid)
from public, anon, authenticated;
grant execute on function
  public.survey_open(uuid),
  public.survey_save_answer(uuid, uuid, jsonb, integer),
  public.survey_view_question(uuid, uuid),
  public.survey_finish(uuid)
to anon, authenticated;

-- The daily run (service role) only.
revoke execute on function public.create_survey_invites() from public, anon, authenticated;
grant execute on function public.create_survey_invites() to service_role;

-- Internal: reads every person's invites without RLS.
revoke all on public.survey_invite_nth from public, anon, authenticated;

-- Internal: they skip the admin check or read other people's rows.
revoke execute on function
  public.survey_row_is_final(),
  public.survey_version_is_final(),
  public.survey_link_lifetime(),
  public.survey_min_group(),
  public.survey_check_questions(uuid, jsonb),
  public.survey_normalize_questions(jsonb),
  public.survey_check_answer(jsonb, jsonb),
  public.survey_intake_questions(),
  public.survey_intake_choice(jsonb, text),
  public.survey_mirror_intake(uuid),
  public.survey_intake_submitted(),
  public.community_survey_id(),
  public.survey_invite_by_token(uuid),
  public.survey_assert_writable(uuid),
  public.survey_answer_json(public.survey_answers),
  public.survey_version_json(public.survey_versions),
  public.survey_period_start(text, timestamptz),
  public.survey_check_period(text),
  public.survey_scope(timestamptz, timestamptz, integer, uuid),
  public.survey_response_events(uuid[]),
  public.survey_stopped_question(uuid),
  public.survey_health(uuid[]),
  public.survey_response_json(uuid, boolean),
  public.email_deliveries()
from public, anon, authenticated;

alter table public.surveys enable row level security;
alter table public.survey_questions enable row level security;
alter table public.survey_drafts enable row level security;
alter table public.survey_versions enable row level security;
alter table public.survey_invites enable row level security;
alter table public.survey_responses enable row level security;
alter table public.survey_answers enable row level security;
alter table public.survey_events enable row level security;

-- Reads for admins; every write goes through the functions above.
create policy "Admins see surveys" on public.surveys for select to authenticated using ((select public.is_admin()));
create policy "Admins see survey questions" on public.survey_questions for select to authenticated using ((select public.is_admin()));
create policy "Admins see survey drafts" on public.survey_drafts for select to authenticated using ((select public.is_admin()));
create policy "Admins see survey versions" on public.survey_versions for select to authenticated using ((select public.is_admin()));
create policy "Admins see survey invites" on public.survey_invites for select to authenticated using ((select public.is_admin()));
create policy "Admins see survey responses" on public.survey_responses for select to authenticated using ((select public.is_admin()));
create policy "Admins see survey answers" on public.survey_answers for select to authenticated using ((select public.is_admin()));
create policy "Admins see survey events" on public.survey_events for select to authenticated using ((select public.is_admin()));
