-- Tests for 20261202000300_tag_counts.sql: tag_people_counts. Each check raises if it fails.

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a1', 'admin@example.org');
insert into public.people (id, email, first_name, last_name, user_id) values
  ('10000000-0000-0000-0000-0000000000a1', 'admin@example.org', 'Ada', 'Admin', '00000000-0000-0000-0000-0000000000a1'),
  ('10000000-0000-0000-0000-0000000000b1', 'amara@example.org', 'Amara', 'A', null),
  ('10000000-0000-0000-0000-0000000000b2', 'bea@example.org', 'Bea', 'B', null),
  ('10000000-0000-0000-0000-0000000000b3', 'carl@example.org', 'Carl', 'C', null),
  ('10000000-0000-0000-0000-0000000000b4', 'dee@example.org', 'Dee', 'D', null),
  ('10000000-0000-0000-0000-0000000000b5', 'not-a-member@example.org', 'Nia', 'N', null);
insert into public.admins (person_id) values ('10000000-0000-0000-0000-0000000000a1');
insert into public.memberships (person_id, join_emails) values
  ('10000000-0000-0000-0000-0000000000b1', false),
  ('10000000-0000-0000-0000-0000000000b2', false),
  ('10000000-0000-0000-0000-0000000000b3', false),
  ('10000000-0000-0000-0000-0000000000b4', false);

create schema t;
grant usage on schema t to public;
create function t.ok(p_name text, p_ok boolean) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAIL %', p_name; end if;
  raise notice 'ok  %', p_name;
end;
$$;
create function t.raises(p_sql text, p_state text) returns boolean language plpgsql as $$
begin
  execute p_sql;
  return false;
exception when others then
  return sqlstate = p_state;
end;
$$;
create function t.refused(p_sql text) returns boolean language sql as $$ select t.raises(p_sql, '42501') $$;

-- Tags by name, kept after the tag is deleted so a leftover id can still be looked for.
create table t.tags (name text primary key, id uuid not null);
create function t.tag(p_name text) returns uuid language sql as $$
  with made as (insert into public.tags (name) values (p_name) returning id)
  insert into t.tags (name, id) select p_name, id from made returning id
$$;
create function t.id(p_name text) returns uuid language sql security definer as $$ select id from t.tags where name = p_name $$;
create function t.ids(p_names text[]) returns jsonb language sql as
  $$ select coalesce(jsonb_agg(t.id(n)), '[]'::jsonb) from unnest(p_names) n $$;
create function t.give(p_tag text, variadic p_people text[]) returns void language sql as $$
  insert into public.member_tags (person_id, tag_id)
  select ('10000000-0000-0000-0000-0000000000' || p)::uuid, t.id(p_tag) from unnest(p_people) p
$$;
create function t.email(p_name text, p_state text, p_rows text[], p_only text[], p_require text[], p_never text[],
                        p_starts_from text default null) returns void language sql as $$
  insert into public.automatic_emails (name, state, trigger, trigger_tag_id, conditions)
  values (p_name, p_state, case when p_starts_from is null then 'join_any' else 'tag_added' end, t.id(p_starts_from),
    jsonb_build_object('version', 2, 'rows', to_jsonb(p_rows), 'only', t.ids(p_only), 'require', t.ids(p_require),
      'never', t.ids(p_never), 'joined', jsonb_build_object('op', 'after', 'from', '2020-01-01')))
$$;
create function t.conditions(p_email text) returns jsonb language sql as
  $$ select conditions from public.automatic_emails where name = p_email $$;
-- A list as tag names, in order.
create function t.list(p_email text, p_kind text) returns text language sql as $$
  select coalesce(string_agg((select name from t.tags where id = x::uuid), ',' order by n), '')
  from jsonb_array_elements_text(t.conditions(p_email) -> p_kind) with ordinality as l(x, n)
$$;
create function t.exists(p_tag text) returns boolean language sql as
  $$ select exists (select 1 from public.tags where id = t.id(p_tag)) $$;
-- Who the email matches, as first names.
create function t.matches(p_email text) returns text language sql as $$
  select coalesce(string_agg(p.first_name, ',' order by p.first_name), '')
  from public.people p, public.automatic_emails e
  where e.name = p_email and public.automatic_email_matches(e.id, p.id)
$$;
grant execute on all functions in schema t to public;

-- Signed in as the admin from here on.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select set_config('request.jwt.claims',
  jsonb_build_object('amr', jsonb_build_array(jsonb_build_object('method', 'otp', 'timestamp', extract(epoch from now())::bigint)))::text, false);

-- ---------- tag_people_counts ----------
select t.ok('no tags: no rows', (select count(*) = 0 from public.tag_people_counts()));
select t.tag('Volunteer'), t.tag('Board'), t.tag('Nobody'), t.tag('Only outsiders');
select t.give('Volunteer', 'b1', 'b2', 'b5'), t.give('Board', 'b1'), t.give('Only outsiders', 'b5');

select t.ok('counts members with the tag', (select people = 2 from public.tag_people_counts() where tag_id = t.id('Volunteer')));
select t.ok('one member', (select people = 1 from public.tag_people_counts() where tag_id = t.id('Board')));
select t.ok('a tag nobody has is left out', (select count(*) = 0 from public.tag_people_counts() where tag_id = t.id('Nobody')));
select t.ok('a tag only non-members have is left out',
  (select count(*) = 0 from public.tag_people_counts() where tag_id = t.id('Only outsiders')));
select t.ok('one row per tag', (select count(*) = 2 and count(distinct tag_id) = 2 from public.tag_people_counts()));

delete from public.memberships where person_id = '10000000-0000-0000-0000-0000000000b2';
select t.ok('someone who left is not counted', (select people = 1 from public.tag_people_counts() where tag_id = t.id('Volunteer')));
insert into public.memberships (person_id, join_emails) values ('10000000-0000-0000-0000-0000000000b2', false);
select t.ok('and is counted again once back', (select people = 2 from public.tag_people_counts() where tag_id = t.id('Volunteer')));

-- ---------- who may call what ----------
set role authenticated;
select t.ok('admin: tag_people_counts', (select count(*) > 0 from public.tag_people_counts()));
select set_config('request.jwt.claim.sub', '', false);
select t.ok('signed-in non-admin: tag_people_counts', t.refused($$select * from public.tag_people_counts()$$));
reset role;
set role anon;
select t.ok('anon: tag_people_counts', t.refused($$select * from public.tag_people_counts()$$));
reset role;

select 'ALL TAG COUNTS TESTS PASSED';
