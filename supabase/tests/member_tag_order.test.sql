-- Tests for 20261203000330_member_tag_order.sql. Each check raises if it fails.

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@example.org'),
  ('00000000-0000-0000-0000-0000000000b1', 'mel@example.org');
insert into public.people (id, email, first_name, last_name, user_id) values
  ('10000000-0000-0000-0000-0000000000a1', 'admin@example.org', 'Ada', 'Admin', '00000000-0000-0000-0000-0000000000a1'),
  ('10000000-0000-0000-0000-0000000000b1', 'mel@example.org', 'Mel', 'Member', '00000000-0000-0000-0000-0000000000b1'),
  ('10000000-0000-0000-0000-0000000000b2', 'nia@example.org', 'Nia', 'Other', null),
  ('10000000-0000-0000-0000-0000000000b3', 'del@example.org', 'Del', 'Deleted', null);
insert into public.admins (person_id) values ('10000000-0000-0000-0000-0000000000a1');
insert into public.memberships (person_id, join_emails)
select id, false from public.people where email in ('mel@example.org', 'nia@example.org', 'del@example.org');
insert into public.tags (id, name) values
  ('40000000-0000-0000-0000-000000000001', 'One'), ('40000000-0000-0000-0000-000000000002', 'Two'),
  ('40000000-0000-0000-0000-000000000003', 'Three'), ('40000000-0000-0000-0000-000000000004', 'Four');

create schema t;
grant usage on schema t to public;
create function t.ok(p_name text, p_ok boolean) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAIL %', p_name; end if;
  raise notice 'ok  %', p_name;
end;
$$;
create function t.eq(p_name text, p_got text, p_want text) returns void language plpgsql as $$
begin
  if p_got is distinct from p_want then raise exception 'FAIL %: got %, want %', p_name, p_got, p_want; end if;
  raise notice 'ok  %', p_name;
end;
$$;
create function t.sign_in(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_user::text, false);
  perform set_config('request.jwt.claims',
    jsonb_build_object('amr', jsonb_build_array(jsonb_build_object('method', 'otp', 'timestamp', extract(epoch from now())::bigint)))::text, false);
  set role authenticated;
end;
$$;
create function t.ada() returns void language sql as $$ select t.sign_in('00000000-0000-0000-0000-0000000000a1') $$;
create function t.raises(p_sql text, p_state text) returns boolean language plpgsql as $$
begin
  execute p_sql;
  return false;
exception when others then
  return sqlstate = p_state;
end;
$$;
-- The order People reads: ordered tags by position, then the rest oldest first.
create function t.tags(p uuid) returns text language sql security definer as $$
  select coalesce(string_agg(g.name, ' ' order by mt.position nulls last, mt.added_at, g.name), '')
  from public.member_tags mt join public.tags g on g.id = mt.tag_id where mt.person_id = p $$;
grant execute on all functions in schema t to public;

select t.ada();
select public.tag_members('40000000-0000-0000-0000-000000000001', array['10000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-0000000000b2']::uuid[]);
reset role;
update public.member_tags set added_at = now() - interval '3 hours';
select t.ada();
select public.tag_members('40000000-0000-0000-0000-000000000002', array['10000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-0000000000b2']::uuid[]);
reset role;
update public.member_tags set added_at = now() - interval '2 hours' where tag_id = '40000000-0000-0000-0000-000000000002';
select t.ada();
select public.tag_members('40000000-0000-0000-0000-000000000003', array['10000000-0000-0000-0000-0000000000b1']::uuid[]);
reset role;
update public.member_tags set added_at = now() - interval '1 hour' where tag_id = '40000000-0000-0000-0000-000000000003';
select t.eq('before any ordering: oldest first', t.tags('10000000-0000-0000-0000-0000000000b1'), 'One Two Three');
select t.ok('existing rows have no position', (select bool_and(position is null) from public.member_tags));

-- ---------- who may call ----------
set role anon;
select t.ok('the public is refused', t.raises($$select public.set_member_tag_order('10000000-0000-0000-0000-0000000000b1', '{}')$$, '42501'));
reset role;
select t.sign_in('00000000-0000-0000-0000-0000000000b1');
select t.ok('a member is refused', t.raises($$select public.set_member_tag_order('10000000-0000-0000-0000-0000000000b1', array['40000000-0000-0000-0000-000000000003']::uuid[])$$, '42501'));
reset role;
select t.ok('anon can''t execute', not has_function_privilege('anon', 'public.set_member_tag_order(uuid,uuid[])', 'execute'));
select t.ok('signed-in admins can', has_function_privilege('authenticated', 'public.set_member_tag_order(uuid,uuid[])', 'execute'));
select t.eq('nothing moved', t.tags('10000000-0000-0000-0000-0000000000b1'), 'One Two Three');

-- ---------- ordering ----------
select t.ada();
select t.eq('reordered', public.set_member_tag_order('10000000-0000-0000-0000-0000000000b1', array[
  '40000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000002']::uuid[]), 'updated');
reset role;
select t.eq('stored', t.tags('10000000-0000-0000-0000-0000000000b1'), 'Three One Two');
select t.eq('someone else with the same tags is untouched', t.tags('10000000-0000-0000-0000-0000000000b2'), 'One Two');
select t.ok('their rows have no position', (select bool_and(position is null) from public.member_tags where person_id = '10000000-0000-0000-0000-0000000000b2'));

select t.ada();
select public.tag_members('40000000-0000-0000-0000-000000000004', array['10000000-0000-0000-0000-0000000000b1']::uuid[]);
reset role;
select t.eq('a tag added later goes last', t.tags('10000000-0000-0000-0000-0000000000b1'), 'Three One Two Four');

select t.ada();
select t.eq('a list missing one of their tags, with a tag they don''t have, a repeat and an unknown id', public.set_member_tag_order('10000000-0000-0000-0000-0000000000b1', array[
  '40000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-0000000000ff', '40000000-0000-0000-0000-000000000004',
  '40000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000003']::uuid[]), 'updated');
reset role;
select t.eq('listed ones in order, the unlisted one after', t.tags('10000000-0000-0000-0000-0000000000b1'), 'Two Four Three One');
select t.ok('no tag was added or removed', (select count(*) = 4 from public.member_tags where person_id = '10000000-0000-0000-0000-0000000000b1')
  and (select count(*) = 2 from public.member_tags where person_id = '10000000-0000-0000-0000-0000000000b2'));
select t.ok('ordering is not a tag event', (select count(*) = 6 from public.tag_events));

select t.ada();
select t.eq('an empty list clears the order', public.set_member_tag_order('10000000-0000-0000-0000-0000000000b1', '{}'), 'updated');
select t.eq('a null list too', public.set_member_tag_order('10000000-0000-0000-0000-0000000000b1', null), 'updated');
reset role;
select t.eq('back to oldest first', t.tags('10000000-0000-0000-0000-0000000000b1'), 'One Two Three Four');

select t.ada();
select public.untag_members('40000000-0000-0000-0000-000000000001', array['10000000-0000-0000-0000-0000000000b1']::uuid[]);
select public.set_member_tag_order('10000000-0000-0000-0000-0000000000b1', array['40000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-000000000002']::uuid[]);
select public.tag_members('40000000-0000-0000-0000-000000000001', array['10000000-0000-0000-0000-0000000000b1']::uuid[]);
reset role;
select t.eq('a tag removed and added again goes last', t.tags('10000000-0000-0000-0000-0000000000b1'), 'Four Three Two One');

-- ---------- refusals ----------
select t.ada();
select t.eq('unknown person', public.set_member_tag_order('10000000-0000-0000-0000-00000000dead', array['40000000-0000-0000-0000-000000000001']::uuid[]), 'not_found');
select t.ok('more than 500 refused', t.raises($$select public.set_member_tag_order('10000000-0000-0000-0000-0000000000b1', array(select gen_random_uuid() from generate_series(1, 501)))$$, '22023'));
select t.ok('deleted', public.delete_people(array['10000000-0000-0000-0000-0000000000b3']::uuid[]) = 1);
select t.eq('a deleted person', public.set_member_tag_order('10000000-0000-0000-0000-0000000000b3', array['40000000-0000-0000-0000-000000000001']::uuid[]), 'not_found');
reset role;
select t.eq('refusals moved nothing', t.tags('10000000-0000-0000-0000-0000000000b1'), 'Four Three Two One');

select 'ALL MEMBER TAG ORDER TESTS PASSED';
