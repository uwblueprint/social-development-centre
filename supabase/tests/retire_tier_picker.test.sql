-- Tests for 20261202000600_retire_tier_picker.sql. Each check raises if it fails.
create schema t;
create function t.ok(p_name text, p_ok boolean) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAIL %', p_name; end if;
  raise notice 'ok  %', p_name;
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
grant usage on schema t to public;
grant execute on all functions in schema t to public;

insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000a1');
insert into public.people (id, email, first_name, user_id) values
  ('10000000-0000-0000-0000-0000000000a1', 'cash@example.org', 'Cam', '00000000-0000-0000-0000-0000000000a1');
insert into public.memberships (person_id, join_emails) values ('10000000-0000-0000-0000-0000000000a1', false);

-- A member with no tier, signed in.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select t.ok('signed-in member: choose_tier', t.refused(format('select public.choose_tier(%L)', (select id from public.tiers order by position limit 1))));
select t.ok('signed-in member: list_offered_tiers', t.refused('select * from public.list_offered_tiers()'));
select t.ok('signed-in member: my_tier_id', t.refused('select public.my_tier_id()'));
reset role;
select t.ok('they still have no tier', (select tier_id is null from public.memberships where person_id = '10000000-0000-0000-0000-0000000000a1'));

set role anon;
select t.ok('anon: choose_tier', t.refused('select public.choose_tier(gen_random_uuid())'));
select t.ok('anon: list_offered_tiers', t.refused('select * from public.list_offered_tiers()'));
select t.ok('anon: my_tier_id', t.refused('select public.my_tier_id()'));
reset role;

select 'ALL RETIRE TIER PICKER TESTS PASSED';
