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
select public.remove_member('10000000-0000-0000-0000-0000000000b2');
select t.ok('deleting from People clears the cancelled entry', (select count(*) = 0 from public.membership_cancellations
  where person_id = '10000000-0000-0000-0000-0000000000b2'));
select t.ok('more than 200 refused', t.raises(
  $$select public.cancel_memberships(array(select gen_random_uuid() from generate_series(1, 201)))$$, '22023'));
reset role;

-- ---------- who may call what ----------
set role anon;
select t.ok('anon: cancel_memberships', t.refused($$select public.cancel_memberships('{}')$$));
select t.ok('anon: cancel_by_token', t.refused($$select public.cancel_by_token(gen_random_uuid())$$));
select t.ok('anon: end_membership', t.refused($$select public.end_membership(gen_random_uuid(), 'member')$$));
select t.ok('anon: end_paid_membership', t.refused($$select public.end_paid_membership(gen_random_uuid())$$));
select t.ok('anon: cannot read cancellations', (select count(*) = 0 from public.membership_cancellations));
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', '', false);
select t.ok('signed-in non-admin: cancel_memberships', t.refused($$select public.cancel_memberships('{}')$$));
select t.ok('signed-in non-admin: cancel_by_token', t.refused($$select public.cancel_by_token(gen_random_uuid())$$));
reset role;

select 'ALL CANCEL MEMBERSHIP TESTS PASSED';
