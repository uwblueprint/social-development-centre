-- Tests for 20261128000100_payment_notifications.sql and 20261128000200_admin_alerts.sql. Runs like
-- admin_notifications.test.sql: every migration applied, Supabase's auth schema present (auth.uid() reads
-- request.jwt.claim.sub, auth.jwt() reads request.jwt.claims). Each check raises if it fails; passing
-- checks print a "pass:" row.

-- ---------- setup: two admins, a member, a non-admin ----------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'suhanya@example.org'),
  ('00000000-0000-0000-0000-0000000000a2', 'sarah@example.org'),
  ('00000000-0000-0000-0000-0000000000b2', 'member@example.org');
insert into public.people (id, email, first_name, last_name, user_id) values
  ('10000000-0000-0000-0000-0000000000a1', 'suhanya@example.org', 'Suhanya', 'K', '00000000-0000-0000-0000-0000000000a1'),
  ('10000000-0000-0000-0000-0000000000a2', 'sarah@example.org', 'Sarah', 'R', '00000000-0000-0000-0000-0000000000a2'),
  ('10000000-0000-0000-0000-0000000000b2', 'member@example.org', 'Plain', 'Member', '00000000-0000-0000-0000-0000000000b2'),
  ('10000000-0000-0000-0000-0000000000c3', 'priya@example.org', 'Priya', 'Patel', null);
insert into public.admins (person_id) values
  ('10000000-0000-0000-0000-0000000000a1'), ('10000000-0000-0000-0000-0000000000a2');
insert into public.memberships (person_id, join_emails) values ('10000000-0000-0000-0000-0000000000c3', false);

create schema tests;
grant usage on schema tests to public;
create function tests.as_user(p_user uuid, p_role text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_user::text, false);
  perform set_config('request.jwt.claims',
    jsonb_build_object('amr', jsonb_build_array(jsonb_build_object('method', 'otp', 'timestamp', extract(epoch from now())::bigint)))::text, false);
  execute format('set role %I', p_role);
end;
$$;
create function tests.check(p_ok boolean, p_name text) returns text language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAILED: %', p_name; end if;
  return 'pass: ' || p_name;
end;
$$;
-- The error code a statement raises, or 'ok'.
create function tests.code(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'ok';
exception when others then
  return sqlstate;
end;
$$;
grant execute on all functions in schema tests to public;

-- ---------- payment notifications ----------
insert into public.subscriptions (id, person_id, paypal_subscription_id, paypal_plan_id, status) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-0000000000c3', 'I-PRIYA', 'P-1', 'active');

insert into public.payments (person_id, subscription_id, amount_cents, currency, paid_at, paypal_transaction_id)
values ('10000000-0000-0000-0000-0000000000c3', '20000000-0000-0000-0000-000000000001', 2500, 'CAD', now(), 'SALE-1');
select tests.check(
  (select count(*) = 1 and min(data -> 'person' ->> 'name') = 'Priya Patel' and min((data ->> 'amount')::int) = 2500
   from public.admin_notifications where type = 'paymentReceived'),
  'a member''s payment writes paymentReceived with the name and amount') as check;

insert into public.payments (id, amount_cents, currency, paid_at, paypal_transaction_id)
values ('30000000-0000-0000-0000-000000000001', 4000, 'CAD', now(), 'SALE-2');
select tests.check(
  (select count(*) = 1 and min(data ->> 'paymentId') = '30000000-0000-0000-0000-000000000001'
   from public.admin_notifications where type = 'paymentUnmatched' and done_at is null),
  'a payment with no person writes paymentUnmatched') as check;
select tests.check(
  (select count(*) = 1 from public.admin_notifications where type = 'paymentReceived'),
  'an unmatched payment is not also paymentReceived') as check;

select tests.as_user('00000000-0000-0000-0000-0000000000a1', 'authenticated');
select public.assign_payment('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-0000000000c3');
reset role;
select tests.check(
  (select done_at is not null and done_by is null from public.admin_notifications where type = 'paymentUnmatched'),
  'assigning the payment closes its paymentUnmatched notification') as check;

insert into public.payments (person_id, kind, amount_cents, currency, paid_at, paypal_transaction_id)
values ('10000000-0000-0000-0000-0000000000c3', 'reversal', -2500, 'CAD', now(), 'REV-1');
select tests.check(
  (select count(*) = 1 and min(data ->> 'kind') = 'reversal' and min((data ->> 'amount')::int) = 2500
   from public.admin_notifications where type = 'refunds'),
  'a reversal writes refunds, with the amount as a positive number') as check;

insert into public.payments (person_id, subscription_id, amount_cents, currency, paid_at, paypal_transaction_id)
values ('10000000-0000-0000-0000-0000000000c3', '20000000-0000-0000-0000-000000000001', 2500, 'CAD', now(), 'SALE-1')
on conflict (paypal_transaction_id) do nothing;
select tests.check(
  (select count(*) = 1 from public.admin_notifications where type = 'paymentReceived'),
  'a repeated webhook (same PayPal id) writes nothing new') as check;

-- What the webhook does on a first and a second failed charge.
update public.subscriptions set status = 'payment_problem', failed_attempts = 1 where id = '20000000-0000-0000-0000-000000000001';
select tests.check(
  (select count(*) = 1 and min(data -> 'person' ->> 'name') = 'Priya Patel'
   from public.admin_notifications where type = 'paymentDeclined'),
  'a declined card writes paymentDeclined') as check;
update public.subscriptions set status = 'suspended', failed_attempts = 2 where id = '20000000-0000-0000-0000-000000000001';
select tests.check(
  (select count(*) = 1 from public.admin_notifications where type = 'paymentsStopped')
  and (select count(*) = 1 from public.admin_notifications where type = 'paymentDeclined'),
  'the second decline suspends: paymentsStopped, not another paymentDeclined') as check;
update public.subscriptions set updated_at = now() where id = '20000000-0000-0000-0000-000000000001';
select tests.check(
  (select count(*) = 1 from public.admin_notifications where type = 'paymentsStopped'),
  'staying suspended writes nothing new') as check;

-- A broken notification never stops the payment being saved.
alter table public.admin_notifications add constraint tests_refuse check (type <> 'paymentReceived') not valid;
insert into public.payments (person_id, amount_cents, currency, paid_at, paypal_transaction_id)
values ('10000000-0000-0000-0000-0000000000c3', 2500, 'CAD', now(), 'SALE-3');
select tests.check((select count(*) = 1 from public.payments where paypal_transaction_id = 'SALE-3'),
  'a failing notification doesn''t stop the payment') as check;
alter table public.admin_notifications drop constraint tests_refuse;

-- ---------- Settings: who gets which alert ----------
select tests.as_user('00000000-0000-0000-0000-0000000000a1', 'authenticated');
select tests.check(
  (select (public.admin_alert_settings() -> 'memberJoins') = '[]'::jsonb
      and (select count(*) from jsonb_object_keys(public.admin_alert_settings())) = 13),
  'every alert starts off, all 13 listed') as check;

select public.set_admin_alerts(jsonb_build_object(
  'memberJoins', jsonb_build_array('10000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-0000000000a2'),
  'paymentReceived', jsonb_build_array('10000000-0000-0000-0000-0000000000a1')));
select tests.check(
  (select jsonb_array_length(public.admin_alert_settings() -> 'memberJoins') = 2
      and jsonb_array_length(public.admin_alert_settings() -> 'paymentReceived') = 1),
  'alerts save') as check;

select tests.check(
  tests.code($$select public.set_admin_alerts('{"memberJoins": ["10000000-0000-0000-0000-0000000000c3"]}')$$) = '22023'
  and jsonb_array_length(public.admin_alert_settings() -> 'memberJoins') = 2,
  'a non-admin can''t be put on an alert, and nothing changes') as check;
select tests.check(tests.code($$select public.set_admin_alerts('{"nope": []}')$$) = '22023', 'an unknown alert is refused') as check;
select tests.check(tests.code($$select public.set_admin_alerts('[]')$$) = '22023', 'a list instead of an object is refused') as check;
select tests.check(tests.code($$select public.set_admin_alerts('{"memberJoins": [1]}')$$) = '22023', 'ids must be strings') as check;
reset role;

select tests.as_user('00000000-0000-0000-0000-0000000000b2', 'authenticated');
select tests.check(tests.code('select public.admin_alert_settings()') = '42501', 'a non-admin can''t read alerts') as check;
select tests.check(tests.code($$select public.set_admin_alerts('{}')$$) = '42501', 'a non-admin can''t change alerts') as check;
select tests.check(tests.code('select * from public.admin_alert_digests()') = '42501', 'signed-in users can''t read digests') as check;
select tests.check(tests.code('select * from public.admin_alert_recipients') = '42501', 'nobody reads the table directly') as check;
reset role;

-- ---------- the daily digest ----------
-- The file may run as one transaction, where now() never moves: put everything so far an hour back and the
-- alerts' start a minute back, as if they'd happened earlier in the day.
update public.admin_notifications set occurred_at = occurred_at - interval '1 hour';
update public.admin_alert_sent set sent_through = now() - interval '1 minute';
select tests.check(
  (select count(*) = 0 from public.admin_alert_digests()),
  'history from before someone joined an alert isn''t sent') as check;

select tests.as_user('00000000-0000-0000-0000-0000000000a1', 'authenticated');
select public.add_member('amira@example.org', 'Amira Khan');
-- An unsubscribe nobody is on: it isn't in anyone's email.
select public.unsubscribe_member('10000000-0000-0000-0000-0000000000c3');
reset role;
insert into public.payments (person_id, amount_cents, currency, paid_at, paypal_transaction_id)
values ('10000000-0000-0000-0000-0000000000c3', 1000, 'CAD', now(), 'SALE-4');

select tests.check(
  (select jsonb_array_length(notifications) = 2 from public.admin_alert_digests() where email = 'suhanya@example.org')
  and (select jsonb_array_length(notifications) = 1 and notifications -> 0 ->> 'type' = 'memberJoins'
       from public.admin_alert_digests() where email = 'sarah@example.org')
  and (select count(*) = 2 from public.admin_alert_digests()),
  'each admin gets only the types they''re on') as check;

select public.record_admin_alert_sent(person_id, through) from public.admin_alert_digests() where email = 'suhanya@example.org';
select tests.check(
  (select count(*) = 1 from public.admin_alert_digests()),
  'once recorded, nothing is sent twice') as check;
select public.record_admin_alert_sent('10000000-0000-0000-0000-0000000000a1', now() - interval '1 day');
select tests.check(
  (select count(*) = 0 from public.admin_alert_digests() where email = 'suhanya@example.org'),
  'recording an older time never moves back') as check;

-- Sarah checks it off in the panel before the run: it's dealt with, so it isn't emailed.
update public.admin_notifications set done_at = now() where type = 'memberJoins';
select tests.check((select count(*) = 0 from public.admin_alert_digests()), 'done notifications aren''t emailed') as check;

-- Taken off every alert and put back: starts from then, not from the old backlog.
select tests.as_user('00000000-0000-0000-0000-0000000000a1', 'authenticated');
select public.set_admin_alerts('{"memberJoins": ["10000000-0000-0000-0000-0000000000a1"]}');
reset role;
update public.admin_notifications set done_at = null where type = 'memberJoins';
select tests.check((select count(*) = 0 from public.admin_alert_digests() where email = 'sarah@example.org'),
  'off every alert: no email') as check;
select tests.as_user('00000000-0000-0000-0000-0000000000a1', 'authenticated');
select public.set_admin_alerts('{"memberJoins": ["10000000-0000-0000-0000-0000000000a1", "10000000-0000-0000-0000-0000000000a2"]}');
reset role;
select tests.check((select count(*) = 0 from public.admin_alert_digests() where email = 'sarah@example.org'),
  'put back on: the old backlog isn''t sent') as check;

-- Removing an admin takes them off every alert.
delete from public.admins where person_id = '10000000-0000-0000-0000-0000000000a2';
select tests.check(
  (select count(*) = 0 from public.admin_alert_recipients where person_id = '10000000-0000-0000-0000-0000000000a2')
  and (select count(*) = 0 from public.admin_alert_sent where person_id = '10000000-0000-0000-0000-0000000000a2'),
  'a removed admin is off every alert') as check;
