\set ON_ERROR_STOP 1
-- The survey's welcome letter: supabase/migrations/20261202002400_survey_intro.sql. Every check raises on failure.
create schema t;
create or replace function t.eq(label text, got anyelement, want anyelement) returns void language plpgsql as $$
begin
  if got is distinct from want then raise exception 'FAIL %: got %, want %', label, got, want; end if;
  raise notice 'ok  %', label;
end $$;
-- The error code a call raises, or 'none'.
create or replace function t.code(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'none';
exception when others then
  return sqlstate;
end $$;
-- Sign in: a fresh sign-in in the JWT, so is_admin() is true for an admin. The user id goes in both places
-- auth.uid() may read it from.
create or replace function t.as_user(p_user uuid, p_role text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_user::text, false);
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', p_user, 'amr', jsonb_build_array(jsonb_build_object('method', 'otp', 'timestamp', extract(epoch from now())::bigint)))::text, false);
  execute format('set role %I', p_role);
end $$;
grant usage on schema t to anon, authenticated; grant execute on all functions in schema t to anon, authenticated;

-- ---------- fixture: one admin, one signed-in non-admin, one member with a link to version 1 ----------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@example.org'),
  ('00000000-0000-0000-0000-0000000000b2', 'member@example.org');
insert into public.people (id, email, first_name, user_id) values
  ('10000000-0000-0000-0000-0000000000a1', 'admin@example.org', 'Ada', '00000000-0000-0000-0000-0000000000a1'),
  ('10000000-0000-0000-0000-0000000000b2', 'member@example.org', 'Mo', '00000000-0000-0000-0000-0000000000b2');
insert into public.admins (person_id) values ('10000000-0000-0000-0000-0000000000a1');
insert into public.memberships (person_id, join_emails) values ('10000000-0000-0000-0000-0000000000b2', false);
insert into public.survey_invites (token, person_id, survey_id, version_id)
select '30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-0000000000b2', v.survey_id, v.id
from public.survey_versions v where v.survey_id = public.community_survey_id() and v.number = 1;

create table t.default_intro as
  select 'A few questions about what matters to you. Your answers help SDC decide what to do next.'::text as intro;
grant select on t.default_intro to anon, authenticated;

-- ---------- versions published before keep the letter the page showed ----------
select t.eq('version 1 has the usual letter', (select intro from public.survey_versions where number = 1), (select intro from t.default_intro));
select t.eq('the draft starts with the usual letter', (select intro from public.survey_drafts), (select intro from t.default_intro));

set role anon;
select t.eq('a link shows its version''s letter',
  public.survey_open('30000000-0000-0000-0000-000000000001') #>> '{version,intro}', (select intro from t.default_intro));
reset role;

-- ---------- only admins save ----------
select t.as_user('00000000-0000-0000-0000-0000000000b2', 'authenticated');
select t.eq('a non-admin can''t save', t.code($$select public.save_survey_draft((select questions from public.survey_versions where number = 1), 'Hi')$$), '42501');
reset role;
set role anon;
select t.eq('anon can''t call save', t.code($$select public.save_survey_draft('[]'::jsonb, 'Hi')$$), '42501');
reset role;

-- ---------- saving checks and tidies the letter ----------
select t.as_user('00000000-0000-0000-0000-0000000000a1', 'authenticated');
select t.eq('an empty letter is refused', t.code($$select public.save_survey_draft((select questions from public.survey_versions where number = 1), E'  \n ')$$), '22023');
select t.eq('a letter over 2000 characters is refused', t.code(format($$select public.save_survey_draft((select questions from public.survey_versions where number = 1), %L)$$, repeat('a', 2001))), '22023');
select t.eq('a letter of 2000 characters saves', t.code(format($$select public.save_survey_draft((select questions from public.survey_versions where number = 1), %L)$$, repeat('a', 2000))), 'none');

select public.save_survey_draft((select questions from public.survey_versions where number = 1), E'  Hello there.\r\nSecond line.  ');
select t.eq('saved trimmed, line breaks kept', (public.survey_editor() #>> '{draft,intro}'), E'Hello there.\nSecond line.');

select public.save_survey_draft((select questions from public.survey_versions where number = 1));
select t.eq('saving without a letter keeps it', (public.survey_editor() #>> '{draft,intro}'), E'Hello there.
Second line.');

-- ---------- a new letter alone publishes a new version ----------
select t.eq('a new letter is a new version', public.publish_survey_draft(), 2);
select t.eq('the version has the letter', (public.survey_editor() #>> '{published,intro}'), E'Hello there.\nSecond line.');
select t.eq('nothing changed: refused', t.code('select public.publish_survey_draft()'), '55000');

-- ---------- discarding brings back the published letter ----------
select public.save_survey_draft((select questions from public.survey_versions where number = 2), 'Something else');
select public.discard_survey_draft();
select t.eq('discard restores the letter', (public.survey_editor() #>> '{draft,intro}'), E'Hello there.\nSecond line.');
reset role;

-- ---------- a link keeps the letter it was sent with; versions never change ----------
set role anon;
select t.eq('an old link keeps version 1''s letter',
  public.survey_open('30000000-0000-0000-0000-000000000001') #>> '{version,intro}', (select intro from t.default_intro));
reset role;
select t.eq('a version''s letter never changes', t.code($$update public.survey_versions set intro = 'x' where number = 2$$), '55000');

select 'ALL SURVEY INTRO TESTS PASSED';
