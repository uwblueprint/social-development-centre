-- Tests for 20261202000500_usable_email.sql: which addresses add_member and add_members store. Each check raises if it fails.

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@example.org'),
  ('00000000-0000-0000-0000-0000000000a2', 'member@example.org');
insert into public.people (id, email, first_name, last_name, user_id) values
  ('10000000-0000-0000-0000-0000000000a1', 'admin@example.org', 'Ada', 'Admin', '00000000-0000-0000-0000-0000000000a1'),
  ('10000000-0000-0000-0000-0000000000a2', 'member@example.org', 'Mel', 'Member', '00000000-0000-0000-0000-0000000000a2');
insert into public.admins (person_id) values ('10000000-0000-0000-0000-0000000000a1');
insert into public.memberships (person_id, join_emails) values ('10000000-0000-0000-0000-0000000000a2', false);

create schema t;
grant usage on schema t to public;
create function t.ok(p_name text, p_ok boolean) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAIL %', p_name; end if;
  raise notice 'ok  %', p_name;
end;
$$;
create function t.as(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_user::text, false);
  perform set_config('request.jwt.claims',
    jsonb_build_object('amr', jsonb_build_array(jsonb_build_object('method', 'otp', 'timestamp', extract(epoch from now())::bigint)))::text, false);
  set role authenticated;
end;
$$;
create function t.refused(p_sql text) returns boolean language plpgsql as $$
begin
  execute p_sql;
  return false;
exception when others then
  return sqlstate = '42501';
end;
$$;
create function t.stored(p_email text) returns boolean language sql as
  $$ select exists (select 1 from public.people where email = p_email) $$;

create table t.before as select (select count(*) from public.people) as people, (select count(*) from public.memberships) as members;

create table t.bad (typed text);
insert into t.bad values
  ('<name@x.org>'), ('mailto:name@x.org'), ('name@x.org.'),
  (U&'\200Bname@x.org'), (U&'na\200Dme@x.org'), (U&'na\00ADme@x.org'), (E'na\x01me@x.org'),
  ('name@.x.org'), ('name@x..org'), ('Name <name@x.org>'), ('name@x.org, other@x.org'), ('name@x.org;other@x.org'),
  ('na me@x.org'), ('name@x .org'), ('"name"@x.org'), ('''name@x.org'''), ('(name)@x.org'), ('name@[10.0.0.1]'),
  ('name@x'), ('name@x.o'), ('name@@x.org'), ('name.x.org'), ('@x.org'), ('name@'), (''),
  (repeat('a', 249) || '@x.org');

create table t.good (typed text, stored text);
insert into t.good values
  ('name@x.org', 'name@x.org'),
  ('first.last+sdc@example.org', 'first.last+sdc@example.org'),
  ('o''brien@example.org', 'o''brien@example.org'),
  ('name@mail.city.example.co.uk', 'name@mail.city.example.co.uk'),
  ('name@example.photography', 'name@example.photography'),
  ('name@my-org.example.ca', 'name@my-org.example.ca'),
  ('  Name@Example.ORG ', 'name@example.org'),
  ('zoë@example.org', 'zoë@example.org'),
  (repeat('b', 248) || '@x.org', repeat('b', 248) || '@x.org');
grant select on all tables in schema t to public;
grant execute on all functions in schema t to public;

-- ---------- who may call ----------
set role anon;
select t.ok('add_member: the public is refused', t.refused($$select public.add_member('anon@x.org', 'A')$$));
select t.ok('add_members: the public is refused', t.refused($$select * from public.add_members('[{"email":"anon@x.org"}]')$$));
select t.ok('usable_email: the public is refused', t.refused($$select public.usable_email('anon@x.org')$$));
reset role;
select t.as('00000000-0000-0000-0000-0000000000a2');
select t.ok('add_member: a member is refused', t.refused($$select public.add_member('member2@x.org', 'A')$$));
select t.ok('add_members: a member is refused', t.refused($$select * from public.add_members('[{"email":"member2@x.org"}]')$$));
select t.ok('usable_email: a member is refused', t.refused($$select public.usable_email('member2@x.org')$$));
reset role;
select t.ok('nothing was stored', (select count(*) from public.people) = (select people from t.before));

-- ---------- add_member ----------
select t.as('00000000-0000-0000-0000-0000000000a1');
select t.ok('add_member refuses ' || left(typed, 40), public.add_member(typed, 'Bad Row') = 'invalid_email') from t.bad;
select t.ok('add_member refuses no address at all', public.add_member(null, 'Bad Row') = 'invalid_email');
reset role;
select t.ok('add_member stored none of them', (select count(*) from public.people) = (select people from t.before)
  and (select count(*) from public.memberships) = (select members from t.before));

select t.as('00000000-0000-0000-0000-0000000000a1');
select t.ok('add_member adds ' || left(typed, 40), public.add_member(typed, 'Good Row') = 'added') from t.good;
select t.ok('add_member again: already a member', public.add_member('NAME@x.org', 'Good Row') = 'already_member');
reset role;
select t.ok('add_member stored ' || left(stored, 40), t.stored(stored)) from t.good;
select t.ok('add_member stored only those', (select count(*) from public.people) = (select people from t.before) + (select count(*) from t.good));

delete from public.people where email in (select stored from t.good);

-- ---------- add_members ----------
create table t.results as select null::text as typed, null::text as email, null::text as result limit 0;
grant insert, select on t.results to public;

select t.as('00000000-0000-0000-0000-0000000000a1');
insert into t.results
select b.typed, r.email, r.result from t.bad b,
  lateral public.add_members(jsonb_build_array(jsonb_build_object('email', b.typed, 'full_name', 'Bad Row'))) r;
select t.ok('add_members refuses ' || left(typed, 40), result = 'invalid_email') from t.results;
select t.ok('add_members answered for every bad row', (select count(*) from t.results) = (select count(*) from t.bad));
select t.ok('add_members refuses a row with no email', (select result = 'invalid_email' from public.add_members('[{"full_name":"No Email"}]')));
reset role;
select t.ok('add_members stored none of them', (select count(*) from public.people) = (select people from t.before));

-- One call, good and bad rows together: a bad row doesn't stop the others.
truncate t.results;
select t.as('00000000-0000-0000-0000-0000000000a1');
insert into t.results
select null, r.email, r.result from public.add_members(
  (select jsonb_agg(jsonb_build_object('email', typed, 'full_name', 'Some Row'))
   from (select typed from t.good union all select typed from t.bad) rows)) r;
reset role;
select t.ok('add_members adds ' || left(g.stored, 40),
  (select result = 'added' from t.results r where r.email = g.stored) and t.stored(g.stored)) from t.good g;
select t.ok('add_members: one answer per row', (select count(*) from t.results) = (select count(*) from t.good) + (select count(*) from t.bad));
select t.ok('add_members: the rest are invalid_email',
  (select count(*) from t.results where result = 'invalid_email') = (select count(*) from t.bad));
select t.ok('add_members stored only the good rows', (select count(*) from public.people) = (select people from t.before) + (select count(*) from t.good));
select t.ok('imported people are members', (select count(*) from public.memberships) = (select members from t.before) + (select count(*) from t.good));

select t.as('00000000-0000-0000-0000-0000000000a1');
select t.ok('add_members again: already members',
  (select bool_and(result = 'already_member') from public.add_members('[{"email":"name@x.org"},{"email":" NAME@X.ORG "}]')));

-- ---------- names given apart (20261202001200_add_member_names) ----------
select t.ok('add_member with the two names', public.add_member('maryann@x.org', 'Mary Ann Smith', null, true, ' Mary Ann ', ' Smith ') = 'added');
select t.ok('add_members with the two names', (select result = 'added' from public.add_members(
  '[{"email":"jeanluc@x.org","full_name":"Jean Luc De La Cruz","first_name":"Jean Luc","last_name":"De La Cruz"}]')));
select t.ok('only a first name', public.add_member('cher@x.org', 'Cher', null, true, 'Cher', '') = 'added');
select t.ok('a full name alone is split as before', public.add_member('split@x.org', 'Mary Ann Smith') = 'added');
select t.ok('add_members with a full name alone is split as before', (select result = 'added' from public.add_members('[{"email":"split2@x.org","full_name":"Mary Ann Smith"}]')));
reset role;
select t.ok('the public can''t execute add_member', not has_function_privilege('anon', 'public.add_member(text,text,timestamptz,boolean,text,text)', 'execute'));
select t.ok('signed-in admins can', has_function_privilege('authenticated', 'public.add_member(text,text,timestamptz,boolean,text,text)', 'execute'));
select t.ok('kept as given: Mary Ann / Smith', (select first_name || '|' || last_name from public.people where email = 'maryann@x.org') = 'Mary Ann|Smith');
select t.ok('kept as given through add_members', (select first_name || '|' || last_name from public.people where email = 'jeanluc@x.org') = 'Jean Luc|De La Cruz');
select t.ok('no last name stored as none', (select first_name = 'Cher' and last_name is null from public.people where email = 'cher@x.org'));
select t.ok('full name alone: Mary / Ann Smith', (select first_name || '|' || last_name from public.people where email = 'split@x.org') = 'Mary|Ann Smith');
select t.ok('full name alone through add_members', (select first_name || '|' || last_name from public.people where email = 'split2@x.org') = 'Mary|Ann Smith');

do $$ begin raise notice 'ALL ADD MEMBERS TESTS PASSED'; end $$;
