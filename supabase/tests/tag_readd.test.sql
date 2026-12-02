-- Tests for 20261202001000_tag_readd_once.sql: a tag removed and added again queues its "tag added"
-- email once while the first is still waiting. Each check raises if it fails.

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a1', 'admin@example.org');
insert into public.people (id, email, first_name, last_name, user_id) values
  ('10000000-0000-0000-0000-0000000000a1', 'admin@example.org', 'Ada', 'Admin', '00000000-0000-0000-0000-0000000000a1'),
  ('10000000-0000-0000-0000-0000000000b1', 'undo@example.org', 'Una', 'U', null),
  ('10000000-0000-0000-0000-0000000000b2', 'bulk1@example.org', 'Bo', 'B', null),
  ('10000000-0000-0000-0000-0000000000b3', 'bulk2@example.org', 'Cy', 'C', null),
  ('10000000-0000-0000-0000-0000000000b4', 'new@example.org', 'Di', 'D', null),
  ('10000000-0000-0000-0000-0000000000b5', 'sent@example.org', 'Ed', 'E', null);
insert into public.admins (person_id) values ('10000000-0000-0000-0000-0000000000a1');
insert into public.memberships (person_id, join_emails) values
  ('10000000-0000-0000-0000-0000000000b1', false), ('10000000-0000-0000-0000-0000000000b2', false),
  ('10000000-0000-0000-0000-0000000000b3', false), ('10000000-0000-0000-0000-0000000000b4', false),
  ('10000000-0000-0000-0000-0000000000b5', false);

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
create function t.p(p_suffix text) returns uuid language sql as $$ select ('10000000-0000-0000-0000-0000000000' || p_suffix)::uuid $$;
create function t.occ(p_suffix text, p_status text default null) returns integer language sql security definer as $$
  select count(*)::int from public.email_occurrences
  where automatic_email_id = '20000000-0000-0000-0000-000000000001' and person_id = t.p(p_suffix)
    and (p_status is null or status = p_status)
$$;
create function t.sends(p_suffix text) returns integer language sql security definer as $$
  select count(*)::int from public.email_sends
  where automatic_email_id = '20000000-0000-0000-0000-000000000001' and person_id = t.p(p_suffix) and status = 'sending'
$$;
grant execute on all functions in schema t to public;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select set_config('request.jwt.claims',
  jsonb_build_object('amr', jsonb_build_array(jsonb_build_object('method', 'otp', 'timestamp', extract(epoch from now())::bigint)))::text, false);

insert into public.tags (id, name) values ('30000000-0000-0000-0000-000000000001', 'Volunteer');
insert into public.automatic_emails (id, name, state, trigger, trigger_tag_id, subject, published_at)
values ('20000000-0000-0000-0000-000000000001', 'Welcome volunteers', 'published', 'tag_added',
        '30000000-0000-0000-0000-000000000001', 'Hi', now());

set role authenticated;

-- Removed, then put back (Undo, Ctrl+Z, or added again by hand), twice over.
select public.tag_members('30000000-0000-0000-0000-000000000001', array[t.p('b1')]);
select public.untag_members('30000000-0000-0000-0000-000000000001', array[t.p('b1')]);
select public.tag_members('30000000-0000-0000-0000-000000000001', array[t.p('b1')]);
select public.untag_members('30000000-0000-0000-0000-000000000001', array[t.p('b1')]);
select public.tag_members('30000000-0000-0000-0000-000000000001', array[t.p('b1')]);
select t.ok('re-added while waiting: still one occurrence', t.occ('b1') = 1);

-- Bulk: two who had it removed and one who never had it, in one call.
select public.tag_members('30000000-0000-0000-0000-000000000001', array[t.p('b2'), t.p('b3')]);
select public.untag_members('30000000-0000-0000-0000-000000000001', array[t.p('b2'), t.p('b3')]);
select public.tag_members('30000000-0000-0000-0000-000000000001', array[t.p('b2'), t.p('b3'), t.p('b4')]);
select t.ok('bulk re-add: one occurrence each', t.occ('b2') = 1 and t.occ('b3') = 1 and t.occ('b4') = 1);

reset role;

select t.ok('a second waiting occurrence for the same person and email is refused',
  t.raises($$insert into public.email_occurrences (automatic_email_id, key, trigger, person_id, event_at, due_on)
             values ('20000000-0000-0000-0000-000000000001', 'tag:999999', 'tag_added', t.p('b1'), now(), public.toronto_today())$$,
           '23505'));

select public.prepare_due_sends();
select t.ok('send day: one send for the person who was re-added', t.sends('b1') = 1);
select t.ok('send day: one send each for the bulk re-add', t.sends('b2') = 1 and t.sends('b3') = 1);

-- After the first email has gone, a later add is a new event and queues again, once.
set role authenticated;
select public.tag_members('30000000-0000-0000-0000-000000000001', array[t.p('b5')]);
reset role;
select public.prepare_due_sends();
set role authenticated;
select public.untag_members('30000000-0000-0000-0000-000000000001', array[t.p('b5')]);
select public.tag_members('30000000-0000-0000-0000-000000000001', array[t.p('b5')]);
select public.untag_members('30000000-0000-0000-0000-000000000001', array[t.p('b5')]);
select public.tag_members('30000000-0000-0000-0000-000000000001', array[t.p('b5')]);
select t.ok('added again after it was sent: one new occurrence waiting',
  t.occ('b5', 'resolved') = 1 and t.occ('b5', 'pending') = 1 and t.occ('b5') = 2);
reset role;

select 'ALL TAG RE-ADD TESTS PASSED';
