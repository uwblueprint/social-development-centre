-- Tests for 20261202001700_manual_payments.sql: record_manual_payment, update_payment, delete_payment. Each check raises
-- if it fails.

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'ada@example.org'),
  ('00000000-0000-0000-0000-0000000000a2', 'bea@example.org'),
  ('00000000-0000-0000-0000-0000000000b1', 'user@example.org');
insert into public.people (id, email, first_name, last_name, user_id) values
  ('10000000-0000-0000-0000-0000000000a1', 'ada@example.org', 'Ada', 'Admin', '00000000-0000-0000-0000-0000000000a1'),
  ('10000000-0000-0000-0000-0000000000a2', 'bea@example.org', 'Bea', 'Admin', '00000000-0000-0000-0000-0000000000a2'),
  ('10000000-0000-0000-0000-0000000000b1', 'user@example.org', 'Uma', 'User', '00000000-0000-0000-0000-0000000000b1'),
  ('10000000-0000-0000-0000-000000000001', 'mem@example.org', 'Mia', 'Member', null),
  ('10000000-0000-0000-0000-000000000002', 'can@example.org', 'Cal', 'Cancelled', null),
  ('10000000-0000-0000-0000-000000000003', 'del@example.org', 'Dee', 'Deleted', null),
  ('10000000-0000-0000-0000-000000000004', 'never@example.org', 'Nev', 'Never', null),
  ('10000000-0000-0000-0000-000000000005', 'pp@example.org', 'Pat', 'PayPal', null),
  ('10000000-0000-0000-0000-000000000006', 'old@example.org', 'Ola', 'Oldtier', null),
  ('10000000-0000-0000-0000-000000000007', 'two@example.org', 'Tom', 'Twice', null),
  ('10000000-0000-0000-0000-000000000008', 'exp@example.org', 'Eve', 'Expired', null);
insert into public.admins (person_id) values ('10000000-0000-0000-0000-0000000000a1'), ('10000000-0000-0000-0000-0000000000a2');
insert into public.tiers (id, name, price_cad, position, archived_at) values
  ('40000000-0000-0000-0000-000000000001', 'Friend', 25, 1, null),
  ('40000000-0000-0000-0000-000000000002', 'Supporter', 50, 2, null),
  ('40000000-0000-0000-0000-000000000003', 'Retired', 10, 3, now());
insert into public.memberships (person_id, tier_id, join_emails) values
  ('10000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', false),
  ('10000000-0000-0000-0000-000000000002', null, false),
  ('10000000-0000-0000-0000-000000000003', null, false),
  ('10000000-0000-0000-0000-000000000005', '40000000-0000-0000-0000-000000000001', false),
  ('10000000-0000-0000-0000-000000000006', '40000000-0000-0000-0000-000000000003', false),
  ('10000000-0000-0000-0000-000000000007', null, false),
  ('10000000-0000-0000-0000-000000000008', null, false),
  ('10000000-0000-0000-0000-0000000000a2', null, false);
update public.memberships set ends_at = '2027-03-01';
update public.memberships set ends_at = '2025-01-15' where person_id = '10000000-0000-0000-0000-000000000008';
insert into public.subscriptions (person_id, paypal_subscription_id, paypal_plan_id, status, tier_id) values
  ('10000000-0000-0000-0000-000000000005', 'I-PAT', 'P-1', 'active', '40000000-0000-0000-0000-000000000001');
select public.end_membership('10000000-0000-0000-0000-000000000002', 'admin');

create schema t;
grant usage on schema t to public;
create function t.ok(p_name text, p_ok boolean) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAIL %', p_name; end if;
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
create function t.bea() returns void language sql as $$ select t.sign_in('00000000-0000-0000-0000-0000000000a2') $$;
-- 'ok', or the error code and detail a statement raises ("22023:amount").
create function t.err(p_sql text) returns text language plpgsql as $$
declare
  v_detail text;
begin
  execute p_sql;
  return 'ok';
exception when others then
  get stacked diagnostics v_detail = pg_exception_detail;
  return sqlstate || coalesce(':' || nullif(v_detail, ''), '');
end;
$$;
create function t.today() returns date language sql stable as $$ select (now() at time zone 'America/Toronto')::date $$;
create function t.ends(p uuid) returns date language sql as $$ select ends_at from public.memberships where person_id = p $$;
create function t.tier(p uuid) returns uuid language sql as $$ select tier_id from public.memberships where person_id = p $$;
create function t.tier_events(p uuid) returns integer language sql as $$
  select count(*)::integer from public.member_events where person_id = p and kind = 'tier_chosen' $$;
create function t.rec(p_person uuid, p_cents integer, p_on date, p_method text, p_tier uuid, p_note text) returns uuid
language sql as $$ select public.record_manual_payment(p_person, p_cents, p_on, p_method, p_tier, p_note) $$;
create table t.ids (name text primary key, id uuid);
grant all on t.ids to public;
grant execute on all functions in schema t to public;

-- ======================================================================== who may call them
select t.ok('privileges: anon can''t execute any of the three', not has_function_privilege('anon', 'public.record_manual_payment(uuid, integer, date, text, uuid, text)', 'execute')
  and not has_function_privilege('anon', 'public.update_payment(uuid, uuid, integer, date, text, text)', 'execute')
  and not has_function_privilege('anon', 'public.delete_payment(uuid)', 'execute'));
select t.ok('privileges: public has no execute either', not exists (
  select 1 from pg_proc p, aclexplode(p.proacl) a
  where p.proname in ('record_manual_payment', 'update_payment', 'delete_payment') and a.grantee = 0));
select t.ok('privileges: signed-in users can execute (the admin check is inside)', has_function_privilege('authenticated', 'public.record_manual_payment(uuid, integer, date, text, uuid, text)', 'execute')
  and has_function_privilege('authenticated', 'public.update_payment(uuid, uuid, integer, date, text, text)', 'execute')
  and has_function_privilege('authenticated', 'public.delete_payment(uuid)', 'execute'));
select t.ok('privileges: helpers aren''t callable by the app', not has_function_privilege('authenticated', 'public.has_live_subscription(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.has_live_subscription(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.payment_snapshot(public.payments)', 'execute'));
select t.ok('privileges: all three are security definer with an empty search_path', (select count(*) = 3 from pg_proc
  where proname in ('record_manual_payment', 'update_payment', 'delete_payment') and prosecdef and proconfig = array['search_path=""']));
select t.ok('privileges: payment_changes can''t be written by the app', not has_table_privilege('authenticated', 'public.payment_changes', 'insert')
  and not has_table_privilege('authenticated', 'public.payment_changes', 'update') and not has_table_privilege('anon', 'public.payment_changes', 'select'));

select t.sign_in('00000000-0000-0000-0000-0000000000b1');
select t.ok('record: a signed-in non-admin is refused', t.err($$select public.record_manual_payment('10000000-0000-0000-0000-000000000001', 2500, '2026-11-01', 'cash', null, null)$$) = '42501');
select t.ok('update: a signed-in non-admin is refused', t.err($$select public.update_payment(gen_random_uuid(), null, 2500, '2026-11-01', 'cash', null)$$) = '42501');
select t.ok('delete: a signed-in non-admin is refused', t.err($$select public.delete_payment(gen_random_uuid())$$) = '42501');
select t.ok('a non-admin can''t read payment_changes rows', (select count(*) = 0 from public.payment_changes));
reset role;
set role anon;
select t.ok('record: anon is refused', t.err($$select public.record_manual_payment('10000000-0000-0000-0000-000000000001', 2500, '2026-11-01', 'cash', null, null)$$) = '42501');
select t.ok('update: anon is refused', t.err($$select public.update_payment(gen_random_uuid(), null, 2500, '2026-11-01', 'cash', null)$$) = '42501');
select t.ok('delete: anon is refused', t.err($$select public.delete_payment(gen_random_uuid())$$) = '42501');
reset role;
select t.ok('nothing was written by the refused calls', (select count(*) = 0 from public.payments) and (select count(*) = 0 from public.payment_changes));

select t.ada();
select t.ok('an admin still can''t insert payments directly (no insert policy)', t.err($$insert into public.payments (person_id, amount_cents, currency, paid_at, method) values ('10000000-0000-0000-0000-000000000001', 100, 'CAD', now(), 'cash')$$) = '42501');
reset role;

-- ======================================================================== record_manual_payment
select t.ada();
insert into t.ids values ('m1', t.rec('10000000-0000-0000-0000-000000000001', 2500, '2026-11-20', 'etransfer', '40000000-0000-0000-0000-000000000002', '  Paid at the AGM  '));
reset role;
select t.ok('record: the row is a CAD payment with no fee, no PayPal id, method and note', (select person_id = '10000000-0000-0000-0000-000000000001'
  and kind = 'payment' and amount_cents = 2500 and fee_cents = 0 and currency = 'CAD' and paypal_transaction_id is null and subscription_id is null
  and method = 'etransfer' and note = 'Paid at the AGM' and recorded_by = '10000000-0000-0000-0000-0000000000a1'
  and tier_id = '40000000-0000-0000-0000-000000000002' and payer_email is null
  from public.payments where id = (select id from t.ids where name = 'm1')));
select t.ok('record: paid_at is noon in Toronto on the date', (select (paid_at at time zone 'America/Toronto') = '2026-11-20 12:00'
  from public.payments where id = (select id from t.ids where name = 'm1')));
select t.ok('record: ends_at = greatest(ends_at, paid_on) + 12 months', t.ends('10000000-0000-0000-0000-000000000001') = '2028-03-01');
select t.ok('record: the tier becomes theirs', t.tier('10000000-0000-0000-0000-000000000001') = '40000000-0000-0000-0000-000000000002'
  and (select tier_chosen_at > now() - interval '1 minute' from public.memberships where person_id = '10000000-0000-0000-0000-000000000001'));
select t.ok('record: one tier_chosen event with the tier''s name', (select count(*) = 1 and min(tier_name) = 'Supporter' from public.member_events
  where person_id = '10000000-0000-0000-0000-000000000001' and kind = 'tier_chosen'));
select t.ok('record: an audit row with what it did to the membership', (select action = 'recorded' and by_person_id = '10000000-0000-0000-0000-0000000000a1'
  and ends_at_before = '2027-03-01' and ends_at_after = '2028-03-01' and tier_changed and tier_before = '40000000-0000-0000-0000-000000000001'
  and tier_after = '40000000-0000-0000-0000-000000000002' and after ->> 'amount_cents' = '2500' and before is null
  from public.payment_changes where payment_id = (select id from t.ids where name = 'm1')));
select t.ok('record: no admin notification (no paymentReceived, no paymentUnmatched)', (select count(*) = 0 from public.admin_notifications));

select t.ada();
select t.ok('record: cash works', t.err($$select t.rec('10000000-0000-0000-0000-000000000007', 1, '2026-11-01', 'cash', null, null)$$) = 'ok');
select t.ok('record: cheque works', t.err($$select t.rec('10000000-0000-0000-0000-000000000007', 2147483647, '2026-11-01', 'cheque', null, '')$$) = 'ok');
reset role;
select t.ok('record: 1 cent and the largest integer are kept exactly; a blank note is no note', (select array_agg(amount_cents order by amount_cents) = array[1, 2147483647]
  and bool_and(note is null) and bool_and(tier_id is null) from public.payments where person_id = '10000000-0000-0000-0000-000000000007'));
select t.ok('record twice: both kept and the end date moved twice, one year each', t.ends('10000000-0000-0000-0000-000000000007') = '2029-03-01');
select t.ok('record without a tier: their tier and tier events are untouched', t.tier('10000000-0000-0000-0000-000000000007') is null
  and t.tier_events('10000000-0000-0000-0000-000000000007') = 0);

select t.ada();
select t.ok('record: amount 0 is refused', t.err($$select t.rec('10000000-0000-0000-0000-000000000001', 0, '2026-11-01', 'cash', null, null)$$) = '22023:amount');
select t.ok('record: a negative amount is refused', t.err($$select t.rec('10000000-0000-0000-0000-000000000001', -2500, '2026-11-01', 'cash', null, null)$$) = '22023:amount');
select t.ok('record: a null amount is refused', t.err($$select t.rec('10000000-0000-0000-0000-000000000001', null, '2026-11-01', 'cash', null, null)$$) = '22023:amount');
select t.ok('record: more than an integer can''t reach it', t.err($$select public.record_manual_payment('10000000-0000-0000-0000-000000000001', 2147483648, '2026-11-01', 'cash', null, null)$$) <> 'ok');
select t.ok('record: a fraction of a cent can''t reach it', t.err($$select public.record_manual_payment('10000000-0000-0000-0000-000000000001', 12.5, '2026-11-01', 'cash', null, null)$$) <> 'ok');
select t.ok('record: online is refused', t.err($$select t.rec('10000000-0000-0000-0000-000000000001', 2500, '2026-11-01', 'online', null, null)$$) = '22023:method');
select t.ok('record: an unknown method is refused', t.err($$select t.rec('10000000-0000-0000-0000-000000000001', 2500, '2026-11-01', 'cash_or_cheque', null, null)$$) = '22023:method');
select t.ok('record: a null method is refused', t.err($$select t.rec('10000000-0000-0000-0000-000000000001', 2500, '2026-11-01', null, null, null)$$) = '22023:method');
select t.ok('record: tomorrow in Toronto is refused', t.err($$select t.rec('10000000-0000-0000-0000-000000000001', 2500, t.today() + 1, 'cash', null, null)$$) = '22023:date');
select t.ok('record: a null date is refused', t.err($$select t.rec('10000000-0000-0000-0000-000000000001', 2500, null, 'cash', null, null)$$) = '22023:date');
select t.ok('record: an impossible date can''t reach it', t.err($$select public.record_manual_payment('10000000-0000-0000-0000-000000000001', 2500, '2026-02-30', 'cash', null, null)$$) = '22008');
select t.ok('record: a note over 2,000 characters is refused', t.err($$select t.rec('10000000-0000-0000-0000-000000000001', 2500, '2026-11-01', 'cash', null, repeat('x', 2001))$$) = '22023:note');
select t.ok('record: a cancelled person is not a member', t.err($$select t.rec('10000000-0000-0000-0000-000000000002', 2500, '2026-11-01', 'cash', null, null)$$) = '22023:not_member');
select t.ok('record: someone who never joined is not a member', t.err($$select t.rec('10000000-0000-0000-0000-000000000004', 2500, '2026-11-01', 'cash', null, null)$$) = '22023:not_member');
select t.ok('record: an admin who isn''t a member is not a member', t.err($$select t.rec('10000000-0000-0000-0000-0000000000a1', 2500, '2026-11-01', 'cash', null, null)$$) = '22023:not_member');
select t.ok('record: an unknown id is not a member', t.err($$select t.rec(gen_random_uuid(), 2500, '2026-11-01', 'cash', null, null)$$) = '22023:not_member');
select t.ok('record: a null person is not a member', t.err($$select t.rec(null, 2500, '2026-11-01', 'cash', null, null)$$) = '22023:not_member');
select t.ok('record: an unknown tier is refused', t.err($$select t.rec('10000000-0000-0000-0000-000000000001', 2500, '2026-11-01', 'cash', gen_random_uuid(), null)$$) = '22023:tier');
select t.ok('record: a deleted tier that isn''t theirs is refused', t.err($$select t.rec('10000000-0000-0000-0000-000000000001', 2500, '2026-11-01', 'cash', '40000000-0000-0000-0000-000000000003', null)$$) = '22023:tier');
reset role;
select t.ok('record: the refused calls wrote nothing', (select count(*) = 3 from public.payments) and (select count(*) = 3 from public.payment_changes)
  and t.ends('10000000-0000-0000-0000-000000000001') = '2028-03-01');

select t.ada();
select t.ok('record: today in Toronto is accepted', t.err($$select t.rec('10000000-0000-0000-0000-000000000008', 1000, t.today(), 'cash', null, null)$$) = 'ok');
reset role;
select t.ok('record: toronto_today is the date in Toronto', public.toronto_today() = (now() at time zone 'America/Toronto')::date);
select t.ok('record: an expired membership runs 12 months from the payment', t.ends('10000000-0000-0000-0000-000000000008') = (t.today() + interval '12 months')::date);

select t.ada();
insert into t.ids values ('far', t.rec('10000000-0000-0000-0000-000000000008', 500, '1999-06-01', 'cheque', null, '<script>alert(1)</script> & "quotes"'));
reset role;
select t.ok('record: a far-past date is accepted and still adds 12 months to the end date (the agreed rule)',
  t.ends('10000000-0000-0000-0000-000000000008') = (t.today() + interval '24 months')::date);
select t.ok('record: a note with HTML is stored as typed', (select note = '<script>alert(1)</script> & "quotes"' from public.payments where id = (select id from t.ids where name = 'far')));

select t.ada();
insert into t.ids values ('old', t.rec('10000000-0000-0000-0000-000000000006', 1000, '2026-10-01', 'cash', '40000000-0000-0000-0000-000000000003', null));
reset role;
select t.ok('record: their own deleted tier is accepted, and nothing about their tier changes', (select tier_id = '40000000-0000-0000-0000-000000000003' from public.payments where id = (select id from t.ids where name = 'old'))
  and t.tier('10000000-0000-0000-0000-000000000006') = '40000000-0000-0000-0000-000000000003' and t.tier_events('10000000-0000-0000-0000-000000000006') = 0);

select t.ada();
insert into t.ids values ('pp', t.rec('10000000-0000-0000-0000-000000000005', 5000, '2026-11-01', 'cash', '40000000-0000-0000-0000-000000000002', null));
reset role;
select t.ok('record: PayPal charging them: the payment has the tier, their tier stays', (select tier_id = '40000000-0000-0000-0000-000000000002' from public.payments where id = (select id from t.ids where name = 'pp'))
  and t.tier('10000000-0000-0000-0000-000000000005') = '40000000-0000-0000-0000-000000000001' and t.tier_events('10000000-0000-0000-0000-000000000005') = 0);
select t.ok('record: PayPal charging them: the end date still moves (the agreed rule)', t.ends('10000000-0000-0000-0000-000000000005') = '2028-03-01');

select t.bea();
select t.ok('record: an admin who is a member can be recorded for', t.err($$select t.rec('10000000-0000-0000-0000-0000000000a2', 2500, '2026-11-01', 'cash', null, null)$$) = 'ok');
reset role;

-- ======================================================================== PayPal rows next to manual ones
insert into public.payments (person_id, amount_cents, fee_cents, currency, paid_at, paypal_transaction_id, tier_id)
values ('10000000-0000-0000-0000-000000000001', 2500, 103, 'CAD', '2026-06-01', 'SALE-1', '40000000-0000-0000-0000-000000000001')
on conflict (paypal_transaction_id) do nothing;
insert into public.payments (person_id, amount_cents, fee_cents, currency, paid_at, paypal_transaction_id)
values ('10000000-0000-0000-0000-000000000001', 2500, 103, 'CAD', '2026-06-01', 'SALE-1')
on conflict (paypal_transaction_id) do nothing;
select t.ok('a repeated PayPal sale still adds nothing (the webhook''s upsert), with manual rows'' empty ids beside it',
  (select count(*) = 1 from public.payments where paypal_transaction_id = 'SALE-1') and (select count(*) > 1 from public.payments where paypal_transaction_id is null));
select t.ok('a PayPal row defaults to online', (select method = 'online' from public.payments where paypal_transaction_id = 'SALE-1'));
select t.ok('a PayPal sale still notifies paymentReceived', (select count(*) = 1 from public.admin_notifications where type = 'paymentReceived'));
select t.ok('an online row must have a PayPal id', t.err($$insert into public.payments (amount_cents, currency, paid_at) values (100, 'CAD', now())$$) like '23514:%');
select t.ok('a manual row can''t have a PayPal id', t.err($$insert into public.payments (person_id, amount_cents, currency, paid_at, method, paypal_transaction_id) values ('10000000-0000-0000-0000-000000000001', 100, 'CAD', now(), 'cash', 'SALE-X')$$) like '23514:%');
select t.ok('a combined cash_or_cheque method can''t be stored', t.err($$insert into public.payments (person_id, amount_cents, currency, paid_at, method) values ('10000000-0000-0000-0000-000000000001', 100, 'CAD', now(), 'cash_or_cheque')$$) like '23514:%');
insert into public.payments (id, person_id, amount_cents, currency, paid_at, paypal_transaction_id) values
  ('30000000-0000-0000-0000-0000000000f1', null, 4000, 'CAD', now(), 'SALE-STRAY');
select t.ok('an unlinked PayPal sale still notifies paymentUnmatched', (select count(*) = 1 from public.admin_notifications where type = 'paymentUnmatched'));

-- ======================================================================== update_payment
select t.ada();
select t.ok('update: an unknown payment is not_found', public.update_payment(gen_random_uuid(), null, 2500, '2026-11-01', 'cash', null) = 'not_found');
select t.ok('update: a PayPal payment is not_manual', public.update_payment((select id from public.payments where paypal_transaction_id = 'SALE-1'), null, 1, '2026-11-01', 'cash', null) = 'not_manual');
select t.ok('update: an unlinked PayPal payment is not_manual', public.update_payment('30000000-0000-0000-0000-0000000000f1', null, 1, '2026-11-01', 'cash', null) = 'not_manual');
reset role;
select t.ok('update: the PayPal rows are untouched', (select amount_cents = 2500 and method = 'online' from public.payments where paypal_transaction_id = 'SALE-1'));

select t.ada();
select t.ok('update: amount 0 is invalid', public.update_payment((select id from t.ids where name = 'm1'), null, 0, '2026-11-20', 'cash', null) = 'invalid');
select t.ok('update: a negative amount is invalid', public.update_payment((select id from t.ids where name = 'm1'), null, -1, '2026-11-20', 'cash', null) = 'invalid');
select t.ok('update: a null amount is invalid', public.update_payment((select id from t.ids where name = 'm1'), null, null, '2026-11-20', 'cash', null) = 'invalid');
select t.ok('update: turning it into online is invalid', public.update_payment((select id from t.ids where name = 'm1'), null, 2500, '2026-11-20', 'online', null) = 'invalid');
select t.ok('update: tomorrow is invalid', public.update_payment((select id from t.ids where name = 'm1'), null, 2500, t.today() + 1, 'cash', null) = 'invalid');
select t.ok('update: a null date is invalid', public.update_payment((select id from t.ids where name = 'm1'), null, 2500, null, 'cash', null) = 'invalid');
select t.ok('update: a note over 2,000 characters is invalid', public.update_payment((select id from t.ids where name = 'm1'), null, 2500, '2026-11-20', 'cash', repeat('y', 2001)) = 'invalid');
select t.ok('update: an unknown tier is invalid', public.update_payment((select id from t.ids where name = 'm1'), gen_random_uuid(), 2500, '2026-11-20', 'cash', null) = 'invalid');
select t.ok('update: a deleted tier that is neither the payment''s nor theirs is invalid', public.update_payment((select id from t.ids where name = 'm1'), '40000000-0000-0000-0000-000000000003', 2500, '2026-11-20', 'cash', null) = 'invalid');
reset role;
select t.ok('update: invalid calls changed nothing', (select amount_cents = 2500 and method = 'etransfer' and note = 'Paid at the AGM' from public.payments where id = (select id from t.ids where name = 'm1'))
  and (select count(*) = 1 from public.payment_changes where payment_id = (select id from t.ids where name = 'm1')));

select t.ada();
select t.ok('update: the same values again', public.update_payment((select id from t.ids where name = 'm1'), '40000000-0000-0000-0000-000000000002', 2500, '2026-11-20', 'etransfer', 'Paid at the AGM') = 'updated');
reset role;
select t.ok('update: saving the same values writes no audit row', (select count(*) = 1 from public.payment_changes where payment_id = (select id from t.ids where name = 'm1')));

-- Bea (another admin) fixes Ada's entry: amount, method, note.
select t.bea();
select t.ok('update: another admin can fix it', public.update_payment((select id from t.ids where name = 'm1'), '40000000-0000-0000-0000-000000000002', 3000, '2026-11-20', 'cash', '') = 'updated');
reset role;
select t.ok('update: amount and method changed, a blank note clears it, the time of day is kept, recorded_by stays', (select amount_cents = 3000 and method = 'cash' and note is null
  and (paid_at at time zone 'America/Toronto') = '2026-11-20 12:00' and recorded_by = '10000000-0000-0000-0000-0000000000a1'
  from public.payments where id = (select id from t.ids where name = 'm1')));
select t.ok('update: the audit row says who and what changed', (select by_person_id = '10000000-0000-0000-0000-0000000000a2' and before ->> 'amount_cents' = '2500'
  and after ->> 'amount_cents' = '3000' and before ->> 'tier_id' = after ->> 'tier_id' from public.payment_changes
  where payment_id = (select id from t.ids where name = 'm1') and action = 'updated'));
select t.ok('update: an amount change leaves the end date', t.ends('10000000-0000-0000-0000-000000000001') = '2028-03-01');
select t.ok('update: no admin notification from an edit (only their PayPal sale''s)', (select count(*) = 1 from public.admin_notifications
  where data -> 'person' ->> 'id' = '10000000-0000-0000-0000-000000000001'));

-- A new date moves the end date it set.
select t.ada();
select public.update_payment((select id from t.ids where name = 'm1'), '40000000-0000-0000-0000-000000000002', 3000, '2027-06-01'::date - 365 * 2, 'cash', null);
reset role;
select t.ok('update: an earlier date: the end date is worked out again from before the payment (still 2027-03-01 + 12 months)',
  t.ends('10000000-0000-0000-0000-000000000001') = '2028-03-01');
select t.ada();
select public.update_payment((select id from t.ids where name = 'm1'), '40000000-0000-0000-0000-000000000002', 3000, t.today(), 'cash', null);
reset role;
select t.ok('update: the date moved: paid_at is noon on the new date', (select (paid_at at time zone 'America/Toronto') = t.today() + time '12:00'
  from public.payments where id = (select id from t.ids where name = 'm1')));
select t.ok('update: a date after the old end date moves the end date to 12 months after it',
  t.ends('10000000-0000-0000-0000-000000000001') = greatest('2028-03-01'::date, (t.today() + interval '12 months')::date));

-- Tier on their latest payment becomes theirs; on an older one it doesn't.
select t.ada();
select public.update_payment((select id from t.ids where name = 'm1'), '40000000-0000-0000-0000-000000000001', 2500, t.today(), 'cash', null);
reset role;
select t.ok('update: tier on their latest payment becomes their tier, with an event', t.tier('10000000-0000-0000-0000-000000000001') = '40000000-0000-0000-0000-000000000001'
  and t.tier_events('10000000-0000-0000-0000-000000000001') = 2);
select t.ok('update: the audit keeps the tier from before the payment', (select tier_changed and tier_before = '40000000-0000-0000-0000-000000000001' and tier_after = '40000000-0000-0000-0000-000000000001'
  from public.payment_changes where payment_id = (select id from t.ids where name = 'm1') order by id desc limit 1));
select t.ada();
select public.update_payment((select id from t.ids where name = 'm1'), '40000000-0000-0000-0000-000000000002', 2500, t.today(), 'cash', null);
insert into t.ids values ('m0', t.rec('10000000-0000-0000-0000-000000000001', 1500, '2026-01-10', 'cheque', null, null));
reset role;
select t.ok('setup: an older payment recorded without a tier', t.tier('10000000-0000-0000-0000-000000000001') = '40000000-0000-0000-0000-000000000002');
select t.ada();
select public.update_payment((select id from t.ids where name = 'm0'), '40000000-0000-0000-0000-000000000001', 1500, '2026-01-10', 'cheque', null);
reset role;
select t.ok('update: a tier on an older payment changes only that payment', t.tier('10000000-0000-0000-0000-000000000001') = '40000000-0000-0000-0000-000000000002'
  and (select tier_id = '40000000-0000-0000-0000-000000000001' from public.payments where id = (select id from t.ids where name = 'm0')));

-- PayPal charging them: their tier stays even on their latest payment.
select t.ada();
select public.update_payment((select id from t.ids where name = 'pp'), '40000000-0000-0000-0000-000000000002', 5000, t.today(), 'cash', null);
reset role;
select t.ok('update: PayPal charging them: their tier stays', t.tier('10000000-0000-0000-0000-000000000005') = '40000000-0000-0000-0000-000000000001'
  and t.tier_events('10000000-0000-0000-0000-000000000005') = 0);

-- A deleted tier stays choosable on a payment that already has it.
select t.ada();
select t.ok('update: the payment''s own deleted tier is accepted', public.update_payment((select id from t.ids where name = 'old'), '40000000-0000-0000-0000-000000000003', 1200, '2026-10-01', 'cash', null) = 'updated');
select public.update_payment((select id from t.ids where name = 'old'), '40000000-0000-0000-0000-000000000001', 1200, '2026-10-01', 'cash', null);
reset role;
select t.ok('update: moving off their deleted tier to a live one on the latest payment changes their tier', t.tier('10000000-0000-0000-0000-000000000006') = '40000000-0000-0000-0000-000000000001');
select t.ada();
select t.ok('update: their old deleted tier is no longer theirs or the payment''s, so it''s refused', public.update_payment((select id from t.ids where name = 'old'), '40000000-0000-0000-0000-000000000003', 1200, '2026-10-01', 'cash', null) = 'invalid');
reset role;

-- The end date moved by something else since: a new date leaves it alone.
update public.memberships set ends_at = '2031-01-01' where person_id = '10000000-0000-0000-0000-000000000007';
select t.ada();
select public.update_payment((select id from public.payments where person_id = '10000000-0000-0000-0000-000000000007' and amount_cents = 1), null, 1, '2025-01-01', 'cash', null);
reset role;
select t.ok('update: an end date someone else moved isn''t touched', t.ends('10000000-0000-0000-0000-000000000007') = '2031-01-01');

-- ======================================================================== delete_payment
select t.ada();
select t.ok('delete: an unknown payment is not_found', public.delete_payment(gen_random_uuid()) = 'not_found');
select t.ok('delete: a PayPal payment is not_manual', public.delete_payment((select id from public.payments where paypal_transaction_id = 'SALE-1')) = 'not_manual');
select t.ok('delete: an unlinked PayPal payment is not_manual', public.delete_payment('30000000-0000-0000-0000-0000000000f1') = 'not_manual');
reset role;
select t.ok('delete: the PayPal rows are still there', (select count(*) = 2 from public.payments where method = 'online'));

-- Record then delete puts the end date and tier back.
insert into public.people (id, email, first_name, last_name) values ('10000000-0000-0000-0000-000000000009', 'undo@example.org', 'Una', 'Undo');
insert into public.memberships (person_id, tier_id, join_emails, ends_at) values ('10000000-0000-0000-0000-000000000009', '40000000-0000-0000-0000-000000000001', false, '2027-05-05');
select t.ada();
insert into t.ids values ('u1', t.rec('10000000-0000-0000-0000-000000000009', 5000, '2026-11-02', 'etransfer', '40000000-0000-0000-0000-000000000002', 'Oops'));
reset role;
select t.ok('setup: recorded: end date and tier moved', t.ends('10000000-0000-0000-0000-000000000009') = '2028-05-05' and t.tier('10000000-0000-0000-0000-000000000009') = '40000000-0000-0000-0000-000000000002');
select t.bea();
select t.ok('delete: another admin can delete it', public.delete_payment((select id from t.ids where name = 'u1')) = 'deleted');
select t.ok('delete: twice is not_found', public.delete_payment((select id from t.ids where name = 'u1')) = 'not_found');
select t.ok('update: a deleted payment is not_found', public.update_payment((select id from t.ids where name = 'u1'), null, 100, '2026-11-02', 'cash', null) = 'not_found');
reset role;
select t.ok('delete: the row is gone', not exists (select 1 from public.payments where id = (select id from t.ids where name = 'u1')));
select t.ok('delete: end date and tier are back', t.ends('10000000-0000-0000-0000-000000000009') = '2027-05-05' and t.tier('10000000-0000-0000-0000-000000000009') = '40000000-0000-0000-0000-000000000001');
select t.ok('delete: the tier going back is logged like a tier change', (select count(*) = 2 and min(tier_name) = 'Friend' from public.member_events
  where person_id = '10000000-0000-0000-0000-000000000009' and kind = 'tier_chosen'));
select t.ok('delete: an audit row keeps what was deleted and who did it', (select by_person_id = '10000000-0000-0000-0000-0000000000a2' and before ->> 'note' = 'Oops' and after is null
  from public.payment_changes where payment_id = (select id from t.ids where name = 'u1') and action = 'deleted'));
select t.ok('delete: no admin notification', (select count(*) = 0 from public.admin_notifications where data -> 'person' ->> 'id' = '10000000-0000-0000-0000-000000000009'));

-- Record, change its date, delete: back to before the payment.
select t.ada();
insert into t.ids values ('u2', t.rec('10000000-0000-0000-0000-000000000009', 5000, '2026-11-02', 'cash', null, null));
select public.update_payment((select id from t.ids where name = 'u2'), null, 5000, t.today(), 'cash', null);
select public.delete_payment((select id from t.ids where name = 'u2'));
reset role;
select t.ok('delete after a date change: end date back to before the payment', t.ends('10000000-0000-0000-0000-000000000009') = '2027-05-05');

-- Two payments, the first deleted: the second's year stays; deleting it too goes back one step.
select t.ada();
insert into t.ids values ('u3', t.rec('10000000-0000-0000-0000-000000000009', 5000, '2026-11-02', 'cash', null, null));
insert into t.ids values ('u4', t.rec('10000000-0000-0000-0000-000000000009', 5000, '2026-11-03', 'cash', null, null));
reset role;
select t.ok('setup: two payments, two years', t.ends('10000000-0000-0000-0000-000000000009') = '2029-05-05');
select t.ada();
select public.delete_payment((select id from t.ids where name = 'u3'));
reset role;
select t.ok('delete: an older payment whose end date was moved since leaves the end date (moved by the newer one)', t.ends('10000000-0000-0000-0000-000000000009') = '2029-05-05');
select t.ada();
select public.delete_payment((select id from t.ids where name = 'u4'));
reset role;
select t.ok('delete: the newer one goes back to what it found (one year from the first, which is gone)', t.ends('10000000-0000-0000-0000-000000000009') = '2028-05-05');

-- A tier changed by someone else since isn't put back.
select t.ada();
insert into t.ids values ('u5', t.rec('10000000-0000-0000-0000-000000000009', 5000, '2026-11-02', 'cash', '40000000-0000-0000-0000-000000000002', null));
reset role;
update public.memberships set tier_id = '40000000-0000-0000-0000-000000000001' where person_id = '10000000-0000-0000-0000-000000000009';
select t.ada();
select public.delete_payment((select id from t.ids where name = 'u5'));
reset role;
select t.ok('delete: a tier changed since stays', t.tier('10000000-0000-0000-0000-000000000009') = '40000000-0000-0000-0000-000000000001');

-- A cancelled member's manual payment can still be fixed or deleted; there is no membership to touch.
insert into public.people (id, email, first_name, last_name) values ('10000000-0000-0000-0000-00000000000a', 'gone@example.org', 'Gus', 'Gone');
insert into public.memberships (person_id, join_emails) values ('10000000-0000-0000-0000-00000000000a', false);
select t.ada();
insert into t.ids values ('c1', t.rec('10000000-0000-0000-0000-00000000000a', 2500, '2026-11-01', 'cash', null, null));
reset role;
select public.end_membership('10000000-0000-0000-0000-00000000000a', 'admin');
select t.ada();
select t.ok('update: a cancelled person''s manual payment can be fixed', public.update_payment((select id from t.ids where name = 'c1'), '40000000-0000-0000-0000-000000000001', 2600, '2026-10-01', 'cash', null) = 'updated');
select t.ok('delete: and deleted', public.delete_payment((select id from t.ids where name = 'c1')) = 'deleted');
select t.ok('record: but nothing new can be recorded for them', t.err($$select t.rec('10000000-0000-0000-0000-00000000000a', 2500, '2026-11-01', 'cash', null, null)$$) = '22023:not_member');
reset role;
select t.ok('cancelled: no membership was made by any of it', not exists (select 1 from public.memberships where person_id = '10000000-0000-0000-0000-00000000000a'));

-- ======================================================================== delete_people with manual payments
select t.ada();
insert into t.ids values ('d1', t.rec('10000000-0000-0000-0000-000000000003', 2500, '2026-11-01', 'cash', '40000000-0000-0000-0000-000000000001', 'Paid by her daughter Jane'));
select t.ok('delete_people: someone with only manual payments is deleted (no PayPal to stop)', public.delete_people(array['10000000-0000-0000-0000-000000000003']::uuid[]) = 1);
reset role;
select t.ok('delete_people: the manual payment stays, from the tombstone, with its amount and tier', (select person_id = '10000000-0000-0000-0000-000000000003' and amount_cents = 2500
  and tier_id = '40000000-0000-0000-0000-000000000001' from public.payments where id = (select id from t.ids where name = 'd1')));
select t.ok('delete_people: the payment''s note goes with their other notes', (select note is null from public.payments where id = (select id from t.ids where name = 'd1'))
  and not exists (select 1 from public.payment_changes where person_id = '10000000-0000-0000-0000-000000000003' and (after ->> 'note' is not null or before ->> 'note' is not null)));
select t.ada();
select t.ok('record: a deleted person is not a member', t.err($$select t.rec('10000000-0000-0000-0000-000000000003', 2500, '2026-11-01', 'cash', null, null)$$) = '22023:not_member');
select t.ok('update: a deleted person''s manual payment can still be fixed', public.update_payment((select id from t.ids where name = 'd1'), null, 2000, '2026-11-01', 'cash', null) = 'updated');
select t.ok('delete: and deleted', public.delete_payment((select id from t.ids where name = 'd1')) = 'deleted');
reset role;

-- ======================================================================== nothing else moved
select t.ok('every manual row is a positive CAD payment with fee 0 and no PayPal id', not exists (select 1 from public.payments where method <> 'online'
  and (kind <> 'payment' or amount_cents <= 0 or fee_cents <> 0 or currency <> 'CAD' or paypal_transaction_id is not null)));
select t.ok('no notification was ever written for a manual payment', (select count(*) = 2 from public.admin_notifications where type in ('paymentReceived', 'paymentUnmatched', 'refunds')));

do $$ begin raise notice 'ALL MANUAL PAYMENTS TESTS PASSED'; end $$;
