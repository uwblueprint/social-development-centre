-- The survey's welcome letter: the few lines a person reads after opening the envelope, before the first
-- question. Admins write it in the Questions tab, and it is saved and published with the questions, so a
-- link shows the letter of the version it was sent with. Every version published before this keeps the
-- letter the page showed until now, which stays the default.

alter table public.survey_versions
  add column intro text not null
    default 'A few questions about what matters to you. Your answers help SDC decide what to do next.';

alter table public.survey_drafts
  add column intro text not null
    default 'A few questions about what matters to you. Your answers help SDC decide what to do next.';

alter table public.survey_versions add constraint survey_versions_intro_length check (char_length(intro) between 1 and 2000);
alter table public.survey_drafts add constraint survey_drafts_intro_length check (char_length(intro) <= 2000);

-- As before (20261126000000_community_survey), with intro among the columns that never change.
create or replace function public.survey_version_is_final()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.published_by is null
     and (new.id, new.survey_id, new.number, new.published_at, new.questions, new.intro)
         is not distinct from (old.id, old.survey_id, old.number, old.published_at, old.questions, old.intro) then
    return new;
  end if;
  raise exception 'survey_versions rows never change' using errcode = '55000';
end;
$$;

-- The letter as stored: trimmed, its lines kept. Raises 22023 when it is empty or too long.
create function public.survey_normalize_intro(p_intro text)
returns text
language plpgsql immutable set search_path = ''
as $$
declare
  t text := btrim(coalesce(p_intro, ''), E' \t\r\n');
begin
  if t = '' then
    raise exception 'Write the welcome letter' using errcode = '22023';
  end if;
  if char_length(t) > 2000 then
    raise exception 'The welcome letter is at most 2000 characters' using errcode = '22023';
  end if;
  return replace(t, E'\r\n', E'\n');
end;
$$;

-- As before, plus the letter. Null p_intro keeps the draft's letter as it is. Returns the time it was saved.
drop function public.save_survey_draft(jsonb);
create function public.save_survey_draft(p_questions jsonb, p_intro text default null)
returns timestamptz
language plpgsql security definer set search_path = ''
as $$
declare
  sid uuid := public.community_survey_id();
  qs jsonb;
  v_intro text;
  saved timestamptz;
begin
  if not public.is_admin() then
    raise exception 'Only admins can edit the survey' using errcode = '42501';
  end if;
  -- One save (or publish) at a time, so two editors can't register one question id with two types.
  perform 1 from public.survey_drafts where survey_id = sid for update;
  perform public.survey_check_questions(sid, p_questions);
  qs := public.survey_normalize_questions(p_questions);
  if p_intro is not null then
    v_intro := public.survey_normalize_intro(p_intro);
  end if;

  -- A question that was never published can still change type: it has no answers yet.
  insert into public.survey_questions (id, survey_id, type)
  select (q ->> 'id')::uuid, sid, q ->> 'type' from jsonb_array_elements(qs) q
  on conflict (id) do update set type = excluded.type
    where public.survey_questions.type <> excluded.type;

  update public.survey_drafts d
  set questions = qs, intro = coalesce(v_intro, d.intro), updated_at = now(), updated_by = public.current_person_id()
  where d.survey_id = sid
  returning d.updated_at into saved;
  return saved;
end;
$$;

-- As before: back to the latest published version, its letter included.
create or replace function public.discard_survey_draft()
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
  update public.survey_drafts d
  set questions = coalesce(latest.questions, '[]'::jsonb), intro = coalesce(latest.intro, d.intro),
      based_on = latest.number, updated_at = now(), updated_by = public.current_person_id()
  where d.survey_id = sid;
end;
$$;

-- As before, and the letter publishes with the questions: a new letter alone is a new version.
create or replace function public.publish_survey_draft()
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
  perform public.survey_normalize_intro(d.intro);
  -- Every question as registered: answers point at survey_questions, so its type must agree.
  if exists (
    select 1 from jsonb_array_elements(d.questions) x
    left join public.survey_questions sq on sq.id = (x ->> 'id')::uuid
    where sq.type is distinct from x ->> 'type'
  ) then
    raise exception 'A question''s type doesn''t match its saved type: save the draft again' using errcode = '22023';
  end if;
  select * into latest from public.survey_versions where survey_id = sid order by number desc limit 1;
  if latest.id is not null and latest.questions = d.questions and latest.intro = d.intro then
    raise exception 'Nothing has changed since version %', latest.number using errcode = '55000';
  end if;
  next_number := coalesce(latest.number, 0) + 1;
  insert into public.survey_versions (survey_id, number, published_by, questions, intro)
  values (sid, next_number, public.current_person_id(), d.questions, d.intro);
  update public.survey_drafts set based_on = next_number where survey_id = sid;
  return next_number;
end;
$$;

-- As before, plus the letter. survey_open and survey_editor read versions through this.
create or replace function public.survey_version_json(v public.survey_versions)
returns jsonb
language sql immutable set search_path = ''
as $$
  select jsonb_build_object('id', v.id, 'number', v.number, 'publishedAt', v.published_at, 'questions', v.questions, 'intro', v.intro)
$$;

-- As before, with the draft's letter.
create or replace function public.survey_editor()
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
    'draft', (select jsonb_build_object('questions', d.questions, 'intro', d.intro, 'basedOn', d.based_on, 'updatedAt', d.updated_at)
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

revoke execute on function public.save_survey_draft(jsonb, text) from public, anon, authenticated;
grant execute on function public.save_survey_draft(jsonb, text) to authenticated;
revoke execute on function public.survey_normalize_intro(text) from public, anon, authenticated;
