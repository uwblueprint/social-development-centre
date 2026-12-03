-- Tests for 20261203000500_rejoin_join_emails_once.sql: someone who joins again (cancelled then added again, or an
-- add undone and made again) has one waiting join email per automatic email, the one for the membership they have
-- now. Each check raises if it fails.

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a1', 'admin@example.org');
insert into public.people (id, email, first_name, last_name, user_id) values
  ('10000000-0000-0000-0000-0000000000a1', 'admin@example.org', 'Ada', 'Admin', '00000000-0000-0000-0000-0000000000a1');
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
create function t.e(p_n integer) returns uuid language sql as $$ select ('20000000-0000-0000-0000-00000000000' || p_n)::uuid $$;
create function t.id(p_email text) returns uuid language sql security definer as $$ select id from public.people where email = p_email $$;
create function t.occ(p_email text, p_status text default null, p_n integer default 1) returns integer language sql security definer as $$
  select count(*)::int from public.email_occurrences
  where automatic_email_id = t.e(p_n) and person_id = t.id(p_email) and (p_status is null or status = p_status)
$$;
create function t.waiting(p_email text, p_n integer default 1) returns integer language sql security definer as $$
  select count(*)::int from public.email_occurrences
  where automatic_email_id = t.e(p_n) and person_id = t.id(p_email) and status in ('pending', 'paused')
$$;
-- The waiting one belongs to the membership they have now.
create function t.current(p_email text, p_n integer default 1) returns boolean language sql security definer as $$
  select count(*) = 1 and bool_and(o.event_at = m.joined_at)
  from public.email_occurrences o join public.memberships m on m.person_id = o.person_id
  where o.automatic_email_id = t.e(p_n) and o.person_id = t.id(p_email) and o.status in ('pending', 'paused')
$$;
-- Days from the day they joined to the day the one-month email waiting for them is due.
create function t.due_after_join(p_email text) returns integer language sql security definer as $$
  select max(o.due_on - (m.joined_at at time zone 'America/Toronto')::date)
  from public.email_occurrences o join public.memberships m on m.person_id = o.person_id
  where o.automatic_email_id = t.e(2) and o.person_id = t.id(p_email) and o.status = 'pending'
$$;
create function t.outbox(p_email text) returns integer language sql security definer as $$
  select count(*)::int from public.outbox_upcoming(60) u where u.person_id = t.id(p_email) and u.automatic_email_id = t.e(1)
$$;
create function t.sends(p_email text, p_status text) returns integer language sql security definer as $$
  select count(*)::int from public.email_sends
  where automatic_email_id = t.e(1) and person_id = t.id(p_email) and status = p_status
$$;
create function t.cancel(p_email text) returns integer language sql as $$ select public.cancel_memberships(array[t.id(p_email)]) $$;
grant execute on all functions in schema t to public;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select set_config('request.jwt.claims',
  jsonb_build_object('amr', jsonb_build_array(jsonb_build_object('method', 'otp', 'timestamp', extract(epoch from now())::bigint)))::text, false);

insert into public.tags (id, name) values ('30000000-0000-0000-0000-000000000001', 'Volunteer');
insert into public.automatic_emails (id, name, state, trigger, trigger_tag_id, delay_amount, delay_unit, subject, published_at) values
  (t.e(1), 'Welcome', 'published', 'join_any', null, 0, 'days', 'Welcome', now()),
  (t.e(2), 'One month in', 'published', 'join_no_referral', null, 30, 'days', 'A month in', now()),
  (t.e(3), 'Welcome volunteers', 'published', 'tag_added', '30000000-0000-0000-0000-000000000001', 0, 'days', 'Hi', now()),
  (t.e(4), 'Cancellation confirmed', 'published', 'cancelled', null, 0, 'days', 'Cancelled', now());

set role authenticated;

-- ---------- cancelled, then added again ----------
select t.ok('added', public.add_member('una@example.org', '', null, true, 'Una', 'U') = 'added');
select t.ok('one welcome waiting', t.waiting('una@example.org') = 1 and t.outbox('una@example.org') = 1);
select public.tag_members('30000000-0000-0000-0000-000000000001', array[t.id('una@example.org')]);
select t.ok('cancelled', t.cancel('una@example.org') = 1);
select t.ok('cancelled: out of the Outbox, still on record until they rejoin or its day comes',
  t.outbox('una@example.org') = 0 and t.waiting('una@example.org') = 1);
select t.ok('added again', public.add_member('una@example.org', '', null, true, 'Una', 'U') = 'added');
select t.ok('added again: one welcome waiting, for this membership',
  t.waiting('una@example.org') = 1 and t.current('una@example.org') and t.outbox('una@example.org') = 1);
select t.ok('the earlier join''s welcome is cancelled', t.occ('una@example.org', 'cancelled') = 1 and t.occ('una@example.org') = 2);
select t.ok('the same for every join email', t.waiting('una@example.org', 2) = 1 and t.current('una@example.org', 2));
select t.ok('their tag email and cancellation email are untouched',
  t.occ('una@example.org', 'pending', 3) = 1 and t.occ('una@example.org', 'pending', 4) = 1);

-- Twice more, in a row.
select t.cancel('una@example.org');
select public.add_member('una@example.org', '', null, true, 'Una', 'U');
select t.cancel('una@example.org');
select public.add_member('una@example.org', '', null, true, 'Una', 'U');
select t.ok('cancelled and added again twice more: still one', t.waiting('una@example.org') = 1 and t.current('una@example.org'));

-- ---------- an add undone, then made again ----------
select public.add_member('bo@example.org', '', null, true, 'Bo', 'B');
select public.remove_member(t.id('bo@example.org'));
select public.add_member('bo@example.org', '', null, true, 'Bo', 'B');
select t.ok('undone and added again: one welcome waiting, for this membership',
  t.waiting('bo@example.org') = 1 and t.current('bo@example.org') and t.outbox('bo@example.org') = 1);

-- ---------- the delay counts from the membership they have now ----------
reset role;
insert into public.people (id, email, first_name) values ('10000000-0000-0000-0000-0000000000c1', 'cy@example.org', 'Cy');
insert into public.memberships (person_id, joined_at, join_emails) values ('10000000-0000-0000-0000-0000000000c1', now() - interval '10 days', true);
select t.ok('joined 10 days ago: one month in is due in 20 days', t.due_after_join('cy@example.org') = 30
  and (select due_on = public.toronto_today() + 20 from public.email_occurrences where automatic_email_id = t.e(2) and person_id = t.id('cy@example.org')));
set role authenticated;
select t.cancel('cy@example.org');
select public.add_member('cy@example.org', '', null, true, 'Cy', 'C');
reset role;
select t.ok('rejoined today: due 30 days from today, once', t.due_after_join('cy@example.org') = 30
  and (select count(*) = 1 and bool_and(due_on = public.toronto_today() + 30) from public.email_occurrences
       where automatic_email_id = t.e(2) and person_id = t.id('cy@example.org') and status = 'pending'));
set role authenticated;

-- ---------- an approval or edit made in the Outbox for the earlier join goes with it ----------
select public.add_member('di@example.org', '', null, true, 'Di', 'D');
reset role;
insert into public.email_sends (occurrence_id, automatic_email_id, person_id, due_on, status, approved_at)
select id, automatic_email_id, person_id, due_on, 'pending', now() from public.email_occurrences
where automatic_email_id = t.e(1) and person_id = t.id('di@example.org');
set role authenticated;
select t.cancel('di@example.org');
select public.add_member('di@example.org', '', null, true, 'Di', 'D');
select t.ok('its waiting send is removed with it', t.sends('di@example.org', 'pending') = 0 and t.waiting('di@example.org') = 1);

-- ---------- added again with join emails off: nothing from the earlier join comes back ----------
select public.add_member('ed@example.org', '', null, true, 'Ed', 'E');
select t.cancel('ed@example.org');
select t.ok('added again, join emails off', public.add_member('ed@example.org', '', null, false, 'Ed', 'E') = 'added');
select t.ok('no welcome waiting', t.waiting('ed@example.org') = 0 and t.outbox('ed@example.org') = 0);

-- ---------- someone else's are untouched ----------
select t.ok('others keep theirs', t.waiting('bo@example.org') = 1 and t.waiting('cy@example.org') = 1);

reset role;

-- ---------- send day ----------
select public.prepare_due_sends();
select t.ok('send day: one welcome each', t.sends('una@example.org', 'sending') = 1 and t.sends('bo@example.org', 'sending') = 1
  and t.sends('di@example.org', 'sending') = 1 and t.sends('ed@example.org', 'sending') = 0);
select t.ok('nothing recorded for the cancelled ones', (select count(*) = 0 from public.email_sends s
  join public.email_occurrences o on o.id = s.occurrence_id where o.status = 'cancelled'));

-- After the welcome has gone, joining again is a new join and queues again, once.
set role authenticated;
select t.cancel('una@example.org');
select public.add_member('una@example.org', '', null, true, 'Una', 'U');
select t.ok('rejoined after it was sent: one new welcome waiting',
  t.occ('una@example.org', 'resolved') = 1 and t.waiting('una@example.org') = 1 and t.current('una@example.org'));
reset role;

-- ---------- the migration's clean-up of what was already doubled ----------
insert into public.people (id, email, first_name) values ('10000000-0000-0000-0000-0000000000f1', 'fay@example.org', 'Fay');
insert into public.memberships (person_id, joined_at, join_emails) values ('10000000-0000-0000-0000-0000000000f1', now(), false);
insert into public.email_occurrences (id, automatic_email_id, key, trigger, person_id, event_at, due_on, status) values
  ('50000000-0000-0000-0000-000000000001', t.e(2), 'join:fay:1', 'join_no_referral', t.id('fay@example.org'), now() - interval '2 days', public.toronto_today() + 28, 'pending'),
  ('50000000-0000-0000-0000-000000000002', t.e(2), 'join:fay:2', 'join_no_referral', t.id('fay@example.org'), now(), public.toronto_today() + 30, 'pending'),
  ('50000000-0000-0000-0000-000000000003', t.e(2), 'join:fay:0', 'join_no_referral', t.id('fay@example.org'), now() - interval '5 days', public.toronto_today() + 25, 'cancelled');
insert into public.email_sends (occurrence_id, automatic_email_id, person_id, due_on, status, approved_at) values
  ('50000000-0000-0000-0000-000000000001', t.e(2), t.id('fay@example.org'), public.toronto_today() + 28, 'pending', now());
create temp table before as select id, status from public.email_occurrences where person_id <> t.id('fay@example.org');
\ir ../migrations/20261203000500_rejoin_join_emails_once.sql
select t.ok('doubled before the fix: the latest join''s is kept, the earlier one cancelled with its waiting send',
  (select status from public.email_occurrences where id = '50000000-0000-0000-0000-000000000002') = 'pending'
  and (select status from public.email_occurrences where id = '50000000-0000-0000-0000-000000000001') = 'cancelled'
  and not exists (select 1 from public.email_sends where occurrence_id = '50000000-0000-0000-0000-000000000001'));
select t.ok('nobody else''s is changed by it', not exists (
  select 1 from before b join public.email_occurrences o on o.id = b.id where o.status <> b.status));

select t.ok('only the database runs the queueing', not has_function_privilege('authenticated', 'public.queue_join_occurrences()', 'execute')
  and not has_function_privilege('anon', 'public.queue_join_occurrences()', 'execute')
  and not exists (select 1 from pg_proc p, aclexplode(p.proacl) a
    where p.oid = 'public.queue_join_occurrences()'::regprocedure and a.grantee = 0));

select 'ALL REJOIN JOIN EMAIL TESTS PASSED';
