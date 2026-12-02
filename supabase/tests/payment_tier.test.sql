-- Tests for 20261202001600_payment_tier.sql. Each check raises if it fails.

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@example.org'),
  ('00000000-0000-0000-0000-0000000000b1', 'member@example.org');
insert into public.people (id, email, first_name, last_name, user_id) values
  ('10000000-0000-0000-0000-0000000000a1', 'admin@example.org', 'Ada', 'Admin', '00000000-0000-0000-0000-0000000000a1'),
  ('10000000-0000-0000-0000-0000000000b1', 'member@example.org', 'Mo', 'Member', '00000000-0000-0000-0000-0000000000b1'),
  ('10000000-0000-0000-0000-0000000000c1', 'cash@example.org', 'Cam', 'Cash', null),
  ('10000000-0000-0000-0000-0000000000c2', 'notier@example.org', 'Nia', 'Notier', null);
insert into public.admins (person_id) values ('10000000-0000-0000-0000-0000000000a1');
insert into public.tiers (id, name, price_cad, position, archived_at) values
  ('40000000-0000-0000-0000-000000000001', 'Friend', 25, 1, null),
  ('40000000-0000-0000-0000-000000000002', 'Supporter', 50, 2, null),
  ('40000000-0000-0000-0000-000000000003', 'Old tier', 10, 3, now());
insert into public.memberships (person_id, tier_id, join_emails) values
  ('10000000-0000-0000-0000-0000000000b1', '40000000-0000-0000-0000-000000000002', false),
  ('10000000-0000-0000-0000-0000000000c1', '40000000-0000-0000-0000-000000000003', false),
  ('10000000-0000-0000-0000-0000000000c2', null, false);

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
create function t.raises(p_sql text, p_state text) returns boolean language plpgsql as $$
begin
  execute p_sql;
  return false;
exception when others then
  return sqlstate = p_state;
end;
$$;
grant execute on all functions in schema t to public;

-- ---------- the column ----------
select t.ok('payments.tier_id exists and is nullable', (select is_nullable = 'YES' from information_schema.columns
  where table_schema = 'public' and table_name = 'payments' and column_name = 'tier_id'));
select t.ok('payments.tier_id references tiers', exists (select 1 from pg_constraint
  where conrelid = 'public.payments'::regclass and contype = 'f' and confrelid = 'public.tiers'::regclass));

-- ---------- back-fill (the migration's statement, run again on rows made after it) ----------
insert into public.subscriptions (id, person_id, paypal_subscription_id, paypal_plan_id, status, tier_id) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-0000000000b1', 'I-MO', 'P-1', 'active', '40000000-0000-0000-0000-000000000002'),
  ('20000000-0000-0000-0000-000000000002', null, 'I-OLD', 'P-0', 'cancelled', null);
insert into public.payments (id, person_id, subscription_id, kind, amount_cents, currency, paid_at, paypal_transaction_id) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-000000000001', 'payment', 5000, 'CAD', now(), 'SALE-1'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-000000000001', 'refund', -5000, 'CAD', now(), 'REFUND-1'),
  ('30000000-0000-0000-0000-000000000003', null, '20000000-0000-0000-0000-000000000002', 'payment', 2000, 'CAD', now(), 'SALE-OLD'),
  ('30000000-0000-0000-0000-000000000004', null, null, 'payment', 4000, 'CAD', now(), 'SALE-STRAY');
update public.payments p
set tier_id = s.tier_id
from public.subscriptions s
where s.id = p.subscription_id and p.tier_id is null and s.tier_id is not null;
select t.ok('back-fill: a sale takes its subscription''s tier', (select tier_id = '40000000-0000-0000-0000-000000000002' from public.payments where paypal_transaction_id = 'SALE-1'));
select t.ok('back-fill: a refund on the same subscription takes it too', (select tier_id = '40000000-0000-0000-0000-000000000002' from public.payments where paypal_transaction_id = 'REFUND-1'));
select t.ok('back-fill: a subscription with no tier leaves it empty', (select tier_id is null from public.payments where paypal_transaction_id = 'SALE-OLD'));
select t.ok('back-fill: no subscription leaves it empty', (select tier_id is null from public.payments where paypal_transaction_id = 'SALE-STRAY'));

-- ---------- assign_payment ----------
select t.sign_in('00000000-0000-0000-0000-0000000000b1');
select t.ok('assign_payment: a non-admin is refused', t.raises($$select public.assign_payment('30000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-0000000000b1')$$, '42501'));
reset role;
set role anon;
select t.ok('assign_payment: anon can''t call it', t.raises($$select public.assign_payment('30000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-0000000000b1')$$, '42501'));
reset role;
select t.ok('assign_payment: no execute for public or anon', not has_function_privilege('anon', 'public.assign_payment(uuid, uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.assign_payment(uuid, uuid)', 'execute'));
select t.ok('setup: stray sale still unassigned', (select person_id is null and tier_id is null from public.payments where paypal_transaction_id = 'SALE-STRAY'));

select t.sign_in('00000000-0000-0000-0000-0000000000a1');
select public.assign_payment('30000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-0000000000b1');
reset role;
select t.ok('assign_payment: a payment with no tier takes the member''s', (select person_id = '10000000-0000-0000-0000-0000000000b1'
  and tier_id = '40000000-0000-0000-0000-000000000002' from public.payments where paypal_transaction_id = 'SALE-STRAY'));

insert into public.payments (id, subscription_id, tier_id, kind, amount_cents, currency, paid_at, paypal_transaction_id) values
  ('30000000-0000-0000-0000-000000000005', null, '40000000-0000-0000-0000-000000000001', 'payment', 2500, 'CAD', now(), 'SALE-KNOWN'),
  ('30000000-0000-0000-0000-000000000006', null, null, 'payment', 1000, 'CAD', now(), 'SALE-CAM'),
  ('30000000-0000-0000-0000-000000000007', null, null, 'payment', 1000, 'CAD', now(), 'SALE-NIA');
select t.sign_in('00000000-0000-0000-0000-0000000000a1');
select public.assign_payment('30000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-0000000000b1');
select public.assign_payment('30000000-0000-0000-0000-000000000006', '10000000-0000-0000-0000-0000000000c1');
select public.assign_payment('30000000-0000-0000-0000-000000000007', '10000000-0000-0000-0000-0000000000c2');
select t.ok('assign_payment: still refuses a second assign', t.raises($$select public.assign_payment('30000000-0000-0000-0000-000000000007', '10000000-0000-0000-0000-0000000000b1')$$, '22023'));
select t.ok('assign_payment: still refuses someone who isn''t a member', t.raises($$select public.assign_payment('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-0000000000a1')$$, '22023'));
reset role;
select t.ok('assign_payment: a tier the payment already knows is kept', (select tier_id = '40000000-0000-0000-0000-000000000001' from public.payments where paypal_transaction_id = 'SALE-KNOWN'));
select t.ok('assign_payment: a member on a deleted tier gives the deleted tier', (select tier_id = '40000000-0000-0000-0000-000000000003' from public.payments where paypal_transaction_id = 'SALE-CAM'));
select t.ok('assign_payment: a member with no tier leaves it empty', (select person_id = '10000000-0000-0000-0000-0000000000c2' and tier_id is null from public.payments where paypal_transaction_id = 'SALE-NIA'));
select t.ok('assign_payment: matching still closes paymentUnmatched', (select count(*) = 4 from public.admin_notifications where type = 'paymentUnmatched' and done_at is not null));

-- ---------- a tier on a payment survives renames, price changes and deletes ----------
update public.tiers set name = 'Supporter plus', price_cad = 60 where id = '40000000-0000-0000-0000-000000000002';
update public.tiers set archived_at = now() where id = '40000000-0000-0000-0000-000000000001';
select t.ok('renamed, repriced and deleted tiers keep their payments', (select count(*) = 4 from public.payments
  where tier_id in ('40000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000002')));
select t.ok('a tier with payments can''t be erased', t.raises($$delete from public.tiers where id = '40000000-0000-0000-0000-000000000001'$$, '23503'));

do $$ begin raise notice 'ALL PAYMENT TIER TESTS PASSED'; end $$;
