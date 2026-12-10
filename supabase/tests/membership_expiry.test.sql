\set ON_ERROR_STOP 1
-- Membership expiry: supabase/migrations/20261203000600_membership_expiry.sql. Every check raises on failure.
create extension dblink;
create schema t;
create function t.eq(label text, got anyelement, want anyelement) returns void language plpgsql as $$
begin
  if got is distinct from want then raise exception 'FAIL %: got %, want %', label, got, want; end if;
  raise notice 'ok  %', label;
end $$;

-- Admin sign-in isn't under test here.
create or replace function public.is_admin() returns boolean language sql stable as $$ select true $$;

create function t.id(p_name text) returns uuid language sql as $$
  select id from public.people where first_name = p_name $$;
-- A member whose membership ended p_days ago.
create function t.member(p_name text, p_days integer, p_id uuid default gen_random_uuid()) returns uuid language plpgsql as $$
begin
  insert into public.people (id, email, first_name) values (p_id, p_name || '@example.org', p_name);
  insert into public.memberships (person_id, joined_at, join_emails, ends_at, ends_at_base)
  values (p_id, now() - interval '3 years', false, public.toronto_today() - p_days, public.toronto_today() - p_days);
  return p_id;
end $$;
create function t.is_member(p_name text) returns boolean language sql as $$
  select exists (select 1 from public.memberships where person_id = t.id(p_name)) $$;
create function t.sources(p_name text) returns text language sql as $$
  select coalesce(string_agg(source, ',' order by cancelled_at), '') from public.membership_cancellations
  where person_id = t.id(p_name) $$;
create function t.conn() returns text language sql as $$
  select format('host=127.0.0.1 port=%s dbname=%s user=postgres', current_setting('port'), current_database()) $$;
set lock_timeout = '5s';

-- ---------- access ----------
select t.eq('anon cannot run it', has_function_privilege('anon', 'public.expire_memberships(integer)', 'execute'), false);
select t.eq('authenticated cannot run it',
  has_function_privilege('authenticated', 'public.expire_memberships(integer)', 'execute'), false);
select t.eq('service_role can', has_function_privilege('service_role', 'public.expire_memberships(integer)', 'execute'), true);
select t.eq('no grant to public', (select count(*) from pg_proc p, aclexplode(p.proacl) a
  where p.proname in ('expire_memberships', 'membership_can_expire', 'membership_expiry_due', 'end_membership',
    'queue_cancellation_occurrences') and a.grantee = 0), 0::bigint);
select t.eq('the rules are closed to authenticated',
  has_function_privilege('authenticated', 'public.membership_can_expire(uuid)', 'execute')
  or has_function_privilege('anon', 'public.membership_can_expire(uuid)', 'execute')
  or has_function_privilege('authenticated', 'public.membership_expiry_due(date, timestamptz)', 'execute'), false);
select t.eq('end_membership still closed to authenticated',
  has_function_privilege('authenticated', 'public.end_membership(uuid, text, text, uuid)', 'execute')
  or has_function_privilege('anon', 'public.end_membership(uuid, text, text, uuid)', 'execute'), false);

-- ---------- the 30 days, on Toronto's calendar ----------
select t.eq('day 30 is not due',
  public.membership_expiry_due('2026-01-01', timestamptz '2026-01-31 12:00 America/Toronto'), false);
select t.eq('the last minute of day 30 in Toronto is not due (already 1 Feb in UTC)',
  public.membership_expiry_due('2026-01-01', timestamptz '2026-01-31 23:59:59 America/Toronto'), false);
select t.eq('midnight in Toronto starts day 31',
  public.membership_expiry_due('2026-01-01', timestamptz '2026-02-01 00:00:00 America/Toronto'), true);
select t.eq('still not due at midnight UTC, the evening before in Toronto',
  public.membership_expiry_due('2026-01-01', timestamptz '2026-02-01 00:00:00 UTC'), false);
select t.eq('daylight time too', public.membership_expiry_due('2026-06-01', timestamptz '2026-07-02 03:59:59 UTC'), false);
select t.eq('daylight time, a second later', public.membership_expiry_due('2026-06-01', timestamptz '2026-07-02 04:00:00 UTC'), true);
select t.eq('the end date itself is not due', public.membership_expiry_due(public.toronto_today()), false);
select t.eq('no end date is never due', public.membership_expiry_due(null), false);
select t.eq('no end date is never due, far in the future', public.membership_expiry_due(null, 'infinity'), false);

-- ---------- fixture ----------
create temp table ids (name text primary key, id uuid);
insert into ids select 'cancel', public.create_automatic_email();
select public.save_automatic_email((select id from ids where name = 'cancel'), jsonb_build_object(
  'name', 'Cancellation confirmed', 'trigger', 'cancelled', 'delay_amount', 0, 'delay_unit', 'days',
  'subject', 'Your membership is cancelled',
  'body', '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Sorry to see you go"}]}]}'::jsonb));
select t.eq('cancellation email publishes', public.publish_automatic_email((select id from ids where name = 'cancel')), '{}'::text[]);

select t.member('future', -10), t.member('today', 0), t.member('day30', 30), t.member('day31', 31), t.member('old', 400);

select t.member('sub-' || s, 60) from unnest(array['pending', 'active', 'payment_problem', 'suspended', 'cancelling', 'cancelled']) s;
insert into public.subscriptions (person_id, paypal_subscription_id, paypal_plan_id, status, cancel_at, cancelled_at)
select t.id('sub-' || s), 'I-' || s, 'P-1', s, case when s = 'cancelling' then now() - interval '40 days' end,
  case when s = 'cancelled' then now() end
from unnest(array['pending', 'active', 'payment_problem', 'suspended', 'cancelling', 'cancelled']) s;
select t.eq('every status is covered', (select array_agg(s order by s) from (select distinct status s from public.subscriptions) x),
  (select array_agg(s order by s) from regexp_split_to_table(
    substring(pg_get_constraintdef((select oid from pg_constraint where conname = 'subscriptions_status_check')) from 'ARRAY\[(.*)\]'),
    ', ') r, lateral (select btrim(split_part(r, '::', 1), '''') s) x));

-- A join waiting on PayPal has no person yet, only the address.
select t.member('joining', 60), t.member('gave-up', 60);
insert into public.subscriptions (id, paypal_subscription_id, paypal_plan_id, status) values
  ('30000000-0000-0000-0000-000000000001', 'I-JOINING', 'P-1', 'pending'),
  ('30000000-0000-0000-0000-000000000002', 'I-GAVE-UP', 'P-1', 'cancelled');
insert into public.join_requests (subscription_id, first_name, last_name, email) values
  ('30000000-0000-0000-0000-000000000001', 'Jo', 'Ining', 'joining@example.org'),
  ('30000000-0000-0000-0000-000000000002', 'Gave', 'Up', 'gave-up@example.org');

select t.member('deleted', 60);
update public.people set deleted_at = now() where id = t.id('deleted');

-- A cash payment the end date doesn't show.
select t.member('paid', 60);
insert into public.payments (person_id, kind, amount_cents, fee_cents, currency, paid_at, method)
values (t.id('paid'), 'payment', 2500, 0, 'CAD', now() - interval '10 days', 'cash');

select t.member('quit', -10);
select t.eq('a member cancels', public.end_membership(t.id('quit'), 'member', 'Moving away'), true);

-- ---------- one run ----------
-- 'paid' passes the rules as stored; the run works their end date out again before it checks.
select t.eq('the rules, read only', (select array_agg(p.first_name order by p.first_name) from public.memberships m
  join public.people p on p.id = m.person_id where public.membership_can_expire(m.person_id)),
  array['day31', 'gave-up', 'old', 'paid', 'sub-cancelled']);
select t.eq('the run ends four', public.expire_memberships(), 4);

select t.eq('future end date stays', t.is_member('future'), true);
select t.eq('ending today stays', t.is_member('today'), true);
select t.eq('day 30 stays', t.is_member('day30'), true);
select t.eq('day 31 ends', t.is_member('day31'), false);
select t.eq('long past ends', t.is_member('old'), false);
select t.eq('pending subscription stays', t.is_member('sub-pending'), true);
select t.eq('active subscription stays', t.is_member('sub-active'), true);
select t.eq('payment problem stays', t.is_member('sub-payment_problem'), true);
select t.eq('suspended stays', t.is_member('sub-suspended'), true);
select t.eq('cancelling stays, even past its date', t.is_member('sub-cancelling'), true);
select t.eq('a cancelled subscription ends', t.is_member('sub-cancelled'), false);
select t.eq('a join waiting on PayPal under their address stays', t.is_member('joining'), true);
select t.eq('a join that was cancelled ends', t.is_member('gave-up'), false);
select t.eq('a deleted person is left alone', t.is_member('deleted'), true);
select t.eq('a payment the end date missed stays', t.is_member('paid'), true);
select t.eq('and their end date is put right', (select ends_at > public.toronto_today() + 300 and ends_at_base = public.toronto_today() - 60
  from public.memberships where person_id = t.id('paid')), true);

-- ---------- what an expiry leaves behind ----------
select t.eq('recorded as expired', t.sources('day31') || '/' || t.sources('old') || '/' || t.sources('sub-cancelled') || '/' || t.sources('gave-up'),
  'expired/expired/expired/expired');
select t.eq('with the membership it ended', (select count(*) from public.membership_cancellations
  where source = 'expired' and cancelled_by is null and reason is null and joined_at < now() - interval '2 years'), 4::bigint);
select t.eq('and its end date', (select array_agg(c.ends_at - public.toronto_today() order by p.first_name)
  from public.membership_cancellations c join public.people p on p.id = c.person_id where c.source = 'expired'),
  array[-31, -60, -400, -60]);
select t.eq('a cancel keeps its end date too', (select ends_at from public.membership_cancellations where person_id = t.id('quit')),
  public.toronto_today() + 10);
select t.eq('on the timeline as cancelled', (select count(*) from public.member_timeline
  where kind = 'cancelled' and person_id in (select person_id from public.membership_cancellations where source = 'expired')), 4::bigint);
select t.eq('admins are told about the cancel only', (select array_agg(data -> 'person' ->> 'name') from public.admin_notifications
  where type = 'cancels'), array['quit']);
select t.eq('the automatic email is queued for the cancel only', (select array_agg(p.first_name) from public.email_occurrences o
  join public.people p on p.id = o.person_id where o.trigger = 'cancelled'), array['quit']);
select t.eq('no automatic email of any kind for them', (select count(*) from public.email_occurrences
  where person_id in (select person_id from public.membership_cancellations where source = 'expired')), 0::bigint);
select t.eq('the cancellation email is settled unsent', (select count(*) from public.membership_cancellations
  where source = 'expired' and email_settled_at is not null and email_claimed_at is null and not email_superseded), 4::bigint);
select t.eq('the cancel''s email is still to go', (select email_settled_at is null from public.membership_cancellations
  where person_id = t.id('quit')), true);
select public.unpublish_automatic_email((select id from ids where name = 'cancel'));
select t.eq('only the cancel''s email is handed out', (select array_agg(to_email) from public.claim_cancellation_emails(50)),
  array['quit@example.org']);
select t.eq('still unclaimed afterwards', (select count(*) from public.membership_cancellations
  where source = 'expired' and email_claimed_at is null and not email_superseded), 4::bigint);

-- ---------- idempotent ----------
select t.eq('a second run does nothing', public.expire_memberships(), 0);
select t.eq('one cancellation each', (select count(*) from public.membership_cancellations where source = 'expired'), 4::bigint);
select t.eq('one event each', (select count(*) from public.member_events where kind = 'cancelled'), 5::bigint);
select t.eq('the same members as before', (select count(*) from public.memberships), 11::bigint);

-- ---------- like a cancel everywhere else ----------
select t.eq('payments before it belong to the old membership',
  public.payment_in_current_membership(t.id('day31'), now() - interval '1 minute'), false);
select t.eq('they can be added again', public.add_member('day31@example.org', 'day31'), 'added');
select t.eq('a member again', t.is_member('day31'), true);
select t.eq('the expiry stays on record', t.sources('day31'), 'expired');
do $$ begin
  perform public.remove_member(t.id('day31'));
  raise exception 'FAIL undo of the add is refused';
exception when sqlstate '22023' then raise notice 'ok  undo of the add is refused, as after a cancel';
end $$;
select t.eq('still a member', t.is_member('day31'), true);
select t.eq('not due again: a new membership has a new end date', public.expire_memberships(), 0);
select t.eq('delete takes them off', public.delete_people(array[t.id('old')]), 1);
select t.eq('with the expiry', (select count(*) from public.membership_cancellations c join public.people p on p.id = c.person_id
  where p.first_name is null and p.deleted_at is not null), 0::bigint);

-- ---------- the cap ----------
select t.member('cap' || g, 40) from generate_series(1, 5) g;
select t.eq('at most the limit', public.expire_memberships(2), 2);
select t.eq('zero ends none', public.expire_memberships(0), 0);
select t.eq('a negative limit ends none', public.expire_memberships(-5), 0);
select t.eq('the rest', public.expire_memberships(null), 3);
select t.member('bulk' || g, 40) from generate_series(1, 205) g;
select t.eq('never more than 200 a run', public.expire_memberships(100000), 200);
select t.eq('the others next time', public.expire_memberships(), 5);

-- ---------- a payment being recorded wins ----------
select t.member('paying', 60);
select dblink_connect('a', t.conn());
select dblink_exec('a', 'begin');
select t.eq('payment in flight', (select id is not null from dblink('a', format(
  'select public.record_manual_payment(%L, 2500, %L, %L, null, null)', t.id('paying'), public.toronto_today(), 'cash')) as r(id uuid)), true);
select t.eq('the run leaves them, without waiting', public.expire_memberships(), 0);
select dblink_exec('a', 'commit');
select t.eq('and after it is saved', public.expire_memberships(), 0);
select t.eq('paid up', (select ends_at > public.toronto_today() + 300 from public.memberships where person_id = t.id('paying')), true);

-- ---------- a renewal arriving wins ----------
select t.member('renewing', 60);
select dblink_exec('a', 'begin');
select * from dblink('a', format('select public.renew_membership(%L, %L)', t.id('renewing'), public.toronto_today() + 300)) as r(x text);
select t.eq('renewal in flight: left alone', public.expire_memberships(), 0);
select dblink_exec('a', 'commit');
select t.eq('renewal saved: left alone', public.expire_memberships(), 0);
select t.eq('renewed', t.is_member('renewing'), true);

-- ---------- a delete in flight ----------
select t.member('leaving', 60);
select dblink_exec('a', 'begin');
select * from dblink('a', format('select public.delete_people(array[%L::uuid])', t.id('leaving'))) as r(n integer);
select t.eq('delete in flight: left alone, no deadlock', public.expire_memberships(), 0);
select dblink_exec('a', 'commit');
select t.eq('deleted, with no expiry written', (select count(*) from public.membership_cancellations c
  join public.people p on p.id = c.person_id where p.email like 'deleted+%' and c.source = 'expired'), 0::bigint);
select t.eq('nothing left to end', public.expire_memberships(), 0);

-- ---------- the run got there first ----------
select t.member('late', 60);
select dblink_exec('a', 'begin');
select t.eq('expiry in flight', (select n from dblink('a', 'select public.expire_memberships()') as r(n integer)), 1);
select dblink_connect('b', t.conn());
select dblink_send_query('b', format('select public.record_manual_payment(%L, 2500, %L, %L, null, null)',
  t.id('late'), public.toronto_today(), 'cash'));
select pg_sleep(0.5);
select t.eq('the payment waits for it', dblink_is_busy('b'), 1);
select dblink_exec('a', 'commit');
select * from dblink_get_result('b', false) as r(id uuid);
select t.eq('then finds no member', dblink_error_message('b') like '%not a member%', true);
select * from dblink_get_result('b', false) as r(id uuid);
select t.eq('no payment written', (select count(*) from public.payments where person_id = t.id('late')), 0::bigint);
select t.eq('ended once', t.sources('late'), 'expired');

-- ---------- checked again under the lock ----------
-- The run has picked both people, then stops at the first. Before it reaches the second, their renewal, a cash
-- payment for the third and a join under the fourth's address are saved.
select t.member('first', 60, '00000000-0000-0000-0000-000000000001'), t.member('second', 60, '00000000-0000-0000-0000-000000000002'),
  t.member('third', 60, '00000000-0000-0000-0000-000000000003'), t.member('fourth', 60, '00000000-0000-0000-0000-000000000004'),
  t.member('fifth', 60, '00000000-0000-0000-0000-000000000005');
create function t.hold() returns trigger language plpgsql as $$
begin
  if old.person_id = '00000000-0000-0000-0000-000000000001' then perform pg_advisory_xact_lock(4242); end if;
  return old;
end $$;
create trigger hold before delete on public.memberships for each row execute function t.hold();
select pg_advisory_lock(4242);
select dblink_send_query('a', 'select public.expire_memberships()');
select pg_sleep(0.5);
select t.eq('the run is part way through', dblink_is_busy('a'), 1);
select public.renew_membership(t.id('second'), public.toronto_today() + 300);
select public.record_manual_payment(t.id('third'), 2500, public.toronto_today(), 'cash', null, null) is not null;
insert into public.subscriptions (id, paypal_subscription_id, paypal_plan_id, status) values
  ('30000000-0000-0000-0000-000000000004', 'I-FOURTH', 'P-1', 'pending');
insert into public.join_requests (subscription_id, first_name, last_name, email) values
  ('30000000-0000-0000-0000-000000000004', 'Fo', 'Urth', 'fourth@example.org');
select pg_advisory_unlock(4242);
select t.eq('it ends the two nothing happened to', (select n from dblink_get_result('a') as r(n integer)), 2);
select * from dblink_get_result('a') as r(n integer);
drop trigger hold on public.memberships;
select t.eq('first ended', t.is_member('first'), false);
select t.eq('second, renewed meanwhile, stays', t.is_member('second'), true);
select t.eq('third, paid meanwhile, stays', t.is_member('third'), true);
select t.eq('fourth, joining meanwhile, stays', t.is_member('fourth'), true);
select t.eq('fifth ended', t.is_member('fifth'), false);
select dblink_disconnect('a');
select dblink_disconnect('b');

select t.eq('no cancels notification from any of it', (select count(*) from public.admin_notifications where type = 'cancels'), 1::bigint);
select t.eq('no email queued by any of it', (select count(*) from public.email_occurrences where trigger = 'cancelled'), 1::bigint);
select t.eq('nothing left to send', (select count(*) from public.claim_cancellation_emails(50)), 0::bigint);

do $$ begin raise notice 'PASSED membership_expiry'; end $$;
