-- Tests for 20261202001010_tag_two_admins.sql: create_new_tag and rename_tag's 'gone'. Each check raises if it fails.

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@example.org'),
  ('00000000-0000-0000-0000-0000000000a2', 'other@example.org');
insert into public.people (id, email, first_name, last_name, user_id) values
  ('10000000-0000-0000-0000-0000000000a1', 'admin@example.org', 'Ada', 'Admin', '00000000-0000-0000-0000-0000000000a1'),
  ('10000000-0000-0000-0000-0000000000a2', 'other@example.org', 'Oli', 'Other', '00000000-0000-0000-0000-0000000000a2');
insert into public.admins (person_id) values ('10000000-0000-0000-0000-0000000000a1');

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
grant execute on all functions in schema t to public;

create function t.as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p_user, false);
  select set_config('request.jwt.claims',
    jsonb_build_object('amr', jsonb_build_array(jsonb_build_object('method', 'otp', 'timestamp', extract(epoch from now())::bigint)))::text, false);
$$;
select t.as('00000000-0000-0000-0000-0000000000a1');
set role authenticated;

-- Another admin made "Volunteer" (and coloured it) a moment ago.
select public.create_tag('Volunteer') as vol \gset
select public.set_tag_color(:'vol', 'emerald');
select public.create_new_tag('  Speaker ') as speaker \gset
select t.ok('create_new_tag: a new name is created', (select name = 'Speaker' from public.tags where id = :'speaker'));
select t.ok('create_new_tag: a name in use (any case or outer spaces) is not taken over',
  public.create_new_tag(' vOLUNTEER ') is null);
select t.ok('create_new_tag: still one Volunteer, colour untouched',
  (select count(*) = 1 and bool_and(color = 'emerald') from public.tags where lower(name) = 'volunteer'));
select t.ok('create_tag still returns the existing tag', public.create_tag('volunteer') = :'vol');

-- Another admin deleted it before this rename arrived.
select public.create_tag('Donor') as donor \gset
select public.delete_tag(:'donor');
select t.ok('rename_tag: a deleted tag is gone, not renamed', public.rename_tag(:'donor', 'Donors') = 'gone');
select t.ok('rename_tag: nothing was made by the rename', not exists (select 1 from public.tags where name = 'Donors'));
select t.ok('rename_tag: a tag that exists is renamed', public.rename_tag(:'vol', 'Volunteers') = 'renamed');
select t.ok('rename_tag: a name in use is taken', public.rename_tag(:'vol', 'speaker') = 'taken');

reset role;
select t.as('00000000-0000-0000-0000-0000000000a2');
set role authenticated;
select t.ok('create_new_tag: admins only', t.raises($$select public.create_new_tag('Nope')$$, '42501'));
reset role;
set role anon;
select t.ok('create_new_tag: not for anon', t.raises($$select public.create_new_tag('Nope')$$, '42501'));
reset role;

select 'ALL TAG TWO ADMINS TESTS PASSED';
