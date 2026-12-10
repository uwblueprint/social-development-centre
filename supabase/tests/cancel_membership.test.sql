-- Tests for 20261129000000_cancel_membership.sql. Each check raises if it fails.

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a1', 'admin@example.org');
insert into public.people (id, email, first_name, last_name, user_id) values
  ('10000000-0000-0000-0000-0000000000a1', 'admin@example.org', 'Ada', 'Admin', '00000000-0000-0000-0000-0000000000a1'),
  ('10000000-0000-0000-0000-0000000000b1', 'paypal@example.org', 'Pat', 'PayPal', null),
  ('10000000-0000-0000-0000-0000000000b2', 'cash@example.org', 'Cam', 'Cash', null),
  ('10000000-0000-0000-0000-0000000000b3', 'link@example.org', 'Lin', 'Link', null),
  ('10000000-0000-0000-0000-0000000000b4', 'never@example.org', 'Nev', 'Never', null);
insert into public.admins (person_id) values ('10000000-0000-0000-0000-0000000000a1');
insert into public.memberships (person_id, join_emails) values
  ('10000000-0000-0000-0000-0000000000b1', false),
  ('10000000-0000-0000-0000-0000000000b2', false),
  ('10000000-0000-0000-0000-0000000000b3', false);
insert into public.subscriptions (id, person_id, paypal_subscription_id, paypal_plan_id, status) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-0000000000b1', 'I-OLD', 'P-1', 'active');

create schema t;
grant usage on schema t to public;
create function t.ok(p_name text, p_ok boolean) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAIL %', p_name; end if;
  raise notice 'ok  %', p_name;
end;
$$;
create function t.as_admin() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
  perform set_config('request.jwt.claims',
    jsonb_build_object('amr', jsonb_build_array(jsonb_build_object('method', 'otp', 'timestamp', extract(epoch from now())::bigint)))::text, false);
  set role authenticated;
end;
$$;
create function t.is_member(p uuid) returns boolean language sql as
  $$ select exists (select 1 from public.memberships where person_id = p) $$;
create function t.raises(p_sql text, p_state text) returns boolean language plpgsql as $$
begin
  execute p_sql;
  return false;
exception when others then
  return sqlstate = p_state;
end;
$$;
create function t.refused(p_sql text) returns boolean language sql as $$ select t.raises(p_sql, '42501') $$;
grant execute on all functions in schema t to public;

-- ---------- PayPal: the subscription ends, and the membership with it ----------
select public.end_paid_membership('20000000-0000-0000-0000-000000000001');
select t.ok('subscription cancelled', (select status = 'cancelled' and cancelled_at is not null
  from public.subscriptions where id = '20000000-0000-0000-0000-000000000001'));
select t.ok('membership ended', not t.is_member('10000000-0000-0000-0000-0000000000b1'));
select t.ok('cancellation recorded', (select count(*) = 1 and min(source) = 'paypal'
  from public.membership_cancellations where person_id = '10000000-0000-0000-0000-0000000000b1'));
select t.ok('timeline shows it', (select count(*) = 1 from public.member_timeline
  where person_id = '10000000-0000-0000-0000-0000000000b1' and kind = 'cancelled'));
select t.ok('admins are told', (select count(*) = 1 and min(data -> 'person' ->> 'name') = 'Pat PayPal'
  from public.admin_notifications where type = 'cancels'));

-- ---------- they rejoin; a late event for the old subscription changes nothing ----------
insert into public.memberships (person_id, join_emails) values ('10000000-0000-0000-0000-0000000000b1', false);
select public.end_paid_membership('20000000-0000-0000-0000-000000000001');
select t.ok('late event keeps the new membership', t.is_member('10000000-0000-0000-0000-0000000000b1'));
select t.ok('and records nothing more', (select count(*) = 1 from public.membership_cancellations
  where person_id = '10000000-0000-0000-0000-0000000000b1'));

-- ---------- a member cancels from their link, with a reason ----------
select t.ok('unknown token', public.cancel_by_token(gen_random_uuid()) = 'not_found');
select t.ok('member cancels', public.cancel_by_token(
  (select unsubscribe_token from public.people where id = '10000000-0000-0000-0000-0000000000b3'), '  Moving away  ') = 'cancelled');
select t.ok('reason kept, trimmed', (select reason = 'Moving away' and source = 'member' and cancelled_by is null
  from public.membership_cancellations where person_id = '10000000-0000-0000-0000-0000000000b3'));
select t.ok('reason in the notification', (select count(*) = 1 from public.admin_notifications
  where type = 'cancels' and data ->> 'reason' = 'Moving away'));
select t.ok('cancelling again is safe', public.cancel_by_token(
  (select unsubscribe_token from public.people where id = '10000000-0000-0000-0000-0000000000b3')) = 'not_member');
select t.ok('still subscribed to emails', (select unsubscribed_at is null
  from public.people where id = '10000000-0000-0000-0000-0000000000b3'));

-- ---------- an admin cancels from People ----------
select t.as_admin();
select t.ok('counts only members', public.cancel_memberships(array[
  '10000000-0000-0000-0000-0000000000b2', '10000000-0000-0000-0000-0000000000b4']::uuid[]) = 1);
select t.ok('admin sees who cancelled it', (select source = 'admin' and cancelled_by = '10000000-0000-0000-0000-0000000000a1'
  from public.membership_cancellations where person_id = '10000000-0000-0000-0000-0000000000b2'));
select t.ok('no notification for an admin cancel', (select count(*) = 2 from public.admin_notifications where type = 'cancels'));
select t.ok('remove_member refuses someone who cancelled (20261203000310)', t.raises(
  $$select public.remove_member('10000000-0000-0000-0000-0000000000b2')$$, '22023'));
select t.ok('and keeps the cancelled entry', (select count(*) = 1 from public.membership_cancellations
  where person_id = '10000000-0000-0000-0000-0000000000b2'));
select t.ok('more than 200 refused', t.raises(
  $$select public.cancel_memberships(array(select gen_random_uuid() from generate_series(1, 201)))$$, '22023'));
reset role;

-- ---------- who may call what ----------
-- ---------- the member's cancellation email (20261201000150_cancellation_email) ----------
-- Everything cancelled above is from "before": settle it, as the migration does for real ones.
update public.membership_cancellations set email_settled_at = now();
insert into public.people (id, email, first_name) values
  ('10000000-0000-0000-0000-0000000000e1', 'eve@example.org', 'Eve'),
  ('10000000-0000-0000-0000-0000000000e2', 'unsub@example.org', null),
  ('10000000-0000-0000-0000-0000000000e3', 'bounced@example.org', 'Bo'),
  ('10000000-0000-0000-0000-0000000000e4', 'late@example.org', 'Lee');
update public.people set unsubscribed_at = now(), unsubscribe_reason = 'self' where email = 'unsub@example.org';
update public.people set bounced_at = now(), bounce_detail = 'hard' where email = 'bounced@example.org';
insert into public.memberships (person_id, join_emails) values
  ('10000000-0000-0000-0000-0000000000e1', false), ('10000000-0000-0000-0000-0000000000e2', false),
  ('10000000-0000-0000-0000-0000000000e3', false), ('10000000-0000-0000-0000-0000000000e4', false);
select public.end_membership('10000000-0000-0000-0000-0000000000e1', 'member');
select public.end_membership('10000000-0000-0000-0000-0000000000e1', 'paypal');
select public.end_membership('10000000-0000-0000-0000-0000000000e2', 'admin');
select public.end_membership('10000000-0000-0000-0000-0000000000e3', 'paypal');
select public.end_membership('10000000-0000-0000-0000-0000000000e4', 'member');
update public.membership_cancellations set cancelled_at = now() - interval '4 days' where person_id = '10000000-0000-0000-0000-0000000000e4';

select t.ok('one email per cancellation, to the unsubscribed too, with their first name and token',
  (select string_agg(to_email || '|' || first_name || '|' || (unsubscribe_token is not null) || '|' || unsubscribed, ',' order by to_email) from public.claim_cancellation_emails())
  = 'eve@example.org|Eve|true|false,late@example.org|Lee|true|false,unsub@example.org||true|true');
select t.ok('a bounced address is settled unsent',
  (select email_settled_at is not null and email_claimed_at is null from public.membership_cancellations where person_id = '10000000-0000-0000-0000-0000000000e3'));
select t.ok('one that waited four days untried is still claimed',
  (select email_settled_at is null and email_claimed_at is not null from public.membership_cancellations where person_id = '10000000-0000-0000-0000-0000000000e4'));
select t.ok('not claimed again while being sent', (select count(*) = 0 from public.claim_cancellation_emails()));
update public.membership_cancellations set email_claimed_at = now() - interval '16 minutes' where person_id = '10000000-0000-0000-0000-0000000000e1';
select t.ok('a failed one is claimed again after 15 minutes', (select string_agg(to_email, ',') = 'eve@example.org' from public.claim_cancellation_emails()));
select public.mark_cancellation_email_sent(id) from public.membership_cancellations where person_id in ('10000000-0000-0000-0000-0000000000e1', '10000000-0000-0000-0000-0000000000e2', '10000000-0000-0000-0000-0000000000e4');
update public.membership_cancellations set email_claimed_at = now() - interval '1 hour';
select t.ok('sent is never claimed again', (select count(*) = 0 from public.claim_cancellation_emails()));
-- Rejoining and cancelling again is a new cancellation, so a new email.
insert into public.memberships (person_id, join_emails) values ('10000000-0000-0000-0000-0000000000e1', false);
select public.end_membership('10000000-0000-0000-0000-0000000000e1', 'member');
select t.ok('cancelling again after rejoining sends again', (select string_agg(to_email, ',') = 'eve@example.org' from public.claim_cancellation_emails()));
-- Cancelled, then a member again before the email went (re-added by an admin, or rejoined): no email.
insert into public.people (id, email, first_name) values ('10000000-0000-0000-0000-0000000000e5', 'back@example.org', 'Bea');
insert into public.memberships (person_id, join_emails) values ('10000000-0000-0000-0000-0000000000e5', false);
select public.end_membership('10000000-0000-0000-0000-0000000000e5', 'admin');
insert into public.memberships (person_id, join_emails) values ('10000000-0000-0000-0000-0000000000e5', false);
select t.ok('a member again is not told they are cancelled', (select count(*) = 0 from public.claim_cancellation_emails()));
select t.ok('and it is settled', (select email_settled_at is not null from public.membership_cancellations where person_id = '10000000-0000-0000-0000-0000000000e5'));
-- A bulk cancel is handed out a few at a time until none are left.
insert into public.people (id, email) select ('10000000-0000-0000-0001-' || lpad(n::text, 12, '0'))::uuid, 'bulk' || n || '@example.org' from generate_series(1, 12) n;
insert into public.memberships (person_id, join_emails) select id, false from public.people where email like 'bulk%@example.org';
select public.end_membership(id, 'admin') from public.people where email like 'bulk%@example.org';
select t.ok('twelve cancelled at once: five', (select count(*) = 5 from public.claim_cancellation_emails()));
select t.ok('five more', (select count(*) = 5 from public.claim_cancellation_emails()));
select t.ok('the last two', (select count(*) = 2 from public.claim_cancellation_emails()));
select t.ok('then none', (select count(*) = 0 from public.claim_cancellation_emails()));
-- A backlog nobody has got to yet is never dropped; only one that was tried and is still unsent after three days.
insert into public.people (id, email) select ('10000000-0000-0000-0002-' || lpad(n::text, 12, '0'))::uuid, 'wait' || n || '@example.org' from generate_series(1, 7) n;
insert into public.memberships (person_id, join_emails) select id, false from public.people where email like 'wait%@example.org';
select public.end_membership(id, 'admin') from public.people where email like 'wait%@example.org';
select t.ok('five of seven claimed', (select count(*) = 5 from public.claim_cancellation_emails()));
update public.membership_cancellations set cancelled_at = now() - interval '4 days', email_claimed_at = email_claimed_at - interval '1 hour'
  where person_id in (select id from public.people where email like 'wait%@example.org');
select t.ok('four days on: the two never tried are still sent', (select count(*) = 2 from public.claim_cancellation_emails()));
select t.ok('the five that were tried and failed are settled', (select count(*) = 5 from public.membership_cancellations c join public.people p on p.id = c.person_id
  where p.email like 'wait%@example.org' and c.email_settled_at is not null));

set role anon;
select t.ok('anon: cancel_memberships', t.refused($$select public.cancel_memberships('{}')$$));
select t.ok('anon: cancel_by_token', t.refused($$select public.cancel_by_token(gen_random_uuid())$$));
select t.ok('anon: end_membership', t.refused($$select public.end_membership(gen_random_uuid(), 'member')$$));
select t.ok('anon: end_paid_membership', t.refused($$select public.end_paid_membership(gen_random_uuid())$$));
select t.ok('anon: claim_cancellation_emails', t.refused($$select public.claim_cancellation_emails()$$));
select t.ok('anon: mark_cancellation_email_sent', t.refused($$select public.mark_cancellation_email_sent(gen_random_uuid())$$));
set role authenticated;
select t.ok('signed-in: claim_cancellation_emails', t.refused($$select public.claim_cancellation_emails()$$));
select t.ok('signed-in: mark_cancellation_email_sent', t.refused($$select public.mark_cancellation_email_sent(gen_random_uuid())$$));
set role anon;
select t.ok('anon: cannot read cancellations', (select count(*) = 0 from public.membership_cancellations));
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', '', false);
select t.ok('signed-in non-admin: cancel_memberships', t.refused($$select public.cancel_memberships('{}')$$));
select t.ok('signed-in non-admin: cancel_by_token', t.refused($$select public.cancel_by_token(gen_random_uuid())$$));
reset role;

select 'ALL CANCEL MEMBERSHIP TESTS PASSED';
