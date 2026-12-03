-- Tests for 20261203000200_payment_fee_fill.sql. Each check raises if it fails.
\ir ../after-deploy/20261202002290_gift_keys.sql

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a1', 'admin@example.org');
insert into public.people (id, email, first_name, last_name, user_id) values
  ('10000000-0000-0000-0000-0000000000a1', 'admin@example.org', 'Ada', 'Admin', '00000000-0000-0000-0000-0000000000a1'),
  ('10000000-0000-0000-0000-0000000000b1', 'member@example.org', 'Mo', 'Member', null);
insert into public.admins (person_id) values ('10000000-0000-0000-0000-0000000000a1');
insert into public.tiers (id, name, price_cad, position) values ('40000000-0000-0000-0000-000000000001', 'Friend', 25, 1);
insert into public.memberships (person_id, tier_id, join_emails) values
  ('10000000-0000-0000-0000-0000000000b1', '40000000-0000-0000-0000-000000000001', false);

create schema t;
grant usage on schema t to public;
create function t.ok(p_name text, p_ok boolean) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAIL %', p_name; end if;
  raise notice 'ok  %', p_name;
end;
$$;
create function t.err(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'ok';
exception when others then
  return sqlstate;
end;
$$;
create function t.sign_in() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
  perform set_config('request.jwt.claims',
    jsonb_build_object('amr', jsonb_build_array(jsonb_build_object('method', 'otp', 'timestamp', extract(epoch from now())::bigint)))::text, false);
  set role authenticated;
end;
$$;
create function t.fee(p_txn text, p_kind text) returns integer language sql as $$
  select fee_cents from public.payments where paypal_transaction_id = p_txn and kind = p_kind
$$;
create function t.queue() returns text language sql as $$
  select coalesce(string_agg(paypal_transaction_id, ',' order by n), '') from public.payments_missing_fee(50) with ordinality as q(paypal_transaction_id, a, b, c, d, n)
$$;
grant execute on all functions in schema t to public;

insert into public.subscriptions (id, person_id, paypal_subscription_id, paypal_plan_id, status, tier_id, gifts_membership, expected_amount_cents) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-0000000000b1', 'I-PLAIN', 'P-1', 'active', '40000000-0000-0000-0000-000000000001', false, null),
  ('20000000-0000-0000-0000-000000000002', null, 'I-GIFT', 'P-2', 'cancelled', '40000000-0000-0000-0000-000000000001', true, 5000),
  ('20000000-0000-0000-0000-000000000003', null, 'I-ODD', 'P-3', 'cancelled', '40000000-0000-0000-0000-000000000001', true, 1400);

insert into public.payments (person_id, subscription_id, kind, amount_cents, fee_cents, currency, paid_at, paypal_transaction_id) values
  ('10000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-000000000001', 'payment', 2500, null, 'CAD', '2026-11-01T15:00:00Z', 'S-NOFEE'),
  ('10000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-000000000001', 'payment', 2500, 103, 'CAD', '2026-11-02T15:00:00Z', 'S-HASFEE'),
  ('10000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-000000000001', 'payment', 2500, 0, 'CAD', '2026-11-03T15:00:00Z', 'S-ZEROFEE'),
  ('10000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-000000000001', 'refund', -2500, null, 'CAD', '2026-11-04T15:00:00Z', 'R-1'),
  (null, null, 'payment', 4000, null, 'CAD', '2026-11-05T15:00:00Z', 'S-STRAY'),
  ('10000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-000000000001', 'payment', 2500, null, 'USD', '2026-11-06T15:00:00Z', 'S-USD');
select public.record_gift_sale('20000000-0000-0000-0000-000000000002', 'S-GIFT', 5000, null, 'CAD', '2026-11-07T15:00:00Z');
select public.record_gift_sale('20000000-0000-0000-0000-000000000003', 'S-ODD', 1400, null, 'CAD', '2026-11-08T15:00:00Z');
select public.record_gift_money_back('R-GIFT', 'S-GIFT', 'refund', -5000, 'CAD', '2026-11-09T15:00:00Z');
insert into public.payments (person_id, kind, amount_cents, currency, paid_at, method, recorded_by) values
  ('10000000-0000-0000-0000-0000000000b1', 'payment', 2500, 'CAD', '2026-11-10T15:00:00Z', 'cash', '10000000-0000-0000-0000-0000000000a1');

create table t.before as select id, person_id, subscription_id, tier_id, kind, amount_cents, currency, paid_at, paypal_transaction_id, payer_email,
  created_at, method, note, recorded_by, needs_review from public.payments;
create function t.untouched() returns boolean language sql as $$
  select not exists (
    (select id, person_id, subscription_id, tier_id, kind, amount_cents, currency, paid_at, paypal_transaction_id, payer_email,
       created_at, method, note, recorded_by, needs_review from public.payments
     except select * from t.before)
    union all
    (select * from t.before
     except select id, person_id, subscription_id, tier_id, kind, amount_cents, currency, paid_at, paypal_transaction_id, payer_email,
       created_at, method, note, recorded_by, needs_review from public.payments))
$$;

-- ---------- which sales are asked about ----------
select t.ok('the queue: sales of a subscription with no fee, oldest first; a gift sale once',
  t.queue() = 'S-NOFEE,S-USD,S-GIFT,S-ODD');
select t.ok('a gift sale is listed with PayPal''s whole amount', (select amount_cents = 5000 and paypal_subscription_id = 'I-GIFT' and currency = 'CAD'
  from public.payments_missing_fee(50) where paypal_transaction_id = 'S-GIFT'));
select t.ok('the limit is kept, and never more than 50', (select count(*) = 2 from public.payments_missing_fee(2))
  and (select count(*) = 4 from public.payments_missing_fee(1000)) and (select count(*) = 0 from public.payments_missing_fee(-1))
  and (select count(*) = 0 from public.payments_missing_fee(null)));

-- ---------- filling ----------
select t.ok('a plain sale gets the fee', public.fill_payment_fee('S-NOFEE', 2500, 103, 'CAD') = 1 and t.fee('S-NOFEE', 'payment') = 103);
select t.ok('a repeat fills nothing and keeps the fee', public.fill_payment_fee('S-NOFEE', 2500, 999, 'CAD') = 0 and t.fee('S-NOFEE', 'payment') = 103);
select t.ok('a fee already stored is never overwritten', public.fill_payment_fee('S-HASFEE', 2500, 1, 'CAD') = 0 and t.fee('S-HASFEE', 'payment') = 103);
select t.ok('a stored fee of $0 is a fee', public.fill_payment_fee('S-ZEROFEE', 2500, 50, 'CAD') = 0 and t.fee('S-ZEROFEE', 'payment') = 0);
select t.ok('another amount fills nothing', public.fill_payment_fee('S-USD', 2600, 50, 'USD') = 0 and t.fee('S-USD', 'payment') is null);
select t.ok('another currency fills nothing', public.fill_payment_fee('S-USD', 2500, 50, 'CAD') = 0 and t.fee('S-USD', 'payment') is null);
select t.ok('a gift sale is checked against the whole charge, not one row', public.fill_payment_fee('S-GIFT', 2500, 50, 'CAD') = 0
  and t.fee('S-GIFT', 'payment') is null and t.fee('S-GIFT', 'gift') is null);
select t.ok('a gift sale''s fee is split to the cent, both rows at once', public.fill_payment_fee('S-GIFT', 5000, 175, 'CAD') = 2
  and t.fee('S-GIFT', 'gift') = 88 and t.fee('S-GIFT', 'payment') = 87);
select t.ok('the split is the one record_gift_sale makes', public.fill_payment_fee('S-ODD', 1400, 71, 'CAD') = 2
  and t.fee('S-ODD', 'gift') = 36 and t.fee('S-ODD', 'payment') = 35);
select t.ok('a refund never gets a fee', public.fill_payment_fee('R-1', 2500, 50, 'CAD') = 0
  and (select fee_cents is null from public.payments where paypal_transaction_id = 'R-1'));
select t.ok('the refund of a gift never gets a fee', public.fill_payment_fee('R-GIFT', 2500, 50, 'CAD') = 0
  and (select bool_and(fee_cents is null) from public.payments where paypal_transaction_id = 'R-GIFT'));
select t.ok('an unknown transaction fills nothing', public.fill_payment_fee('S-NOPE', 2500, 50, 'CAD') = 0);
select t.ok('a manual payment never gets a fee', (select fee_cents is null from public.payments where method = 'cash'));
select t.ok('a negative fee is refused', t.err($$select public.fill_payment_fee('S-USD', 2500, -1, 'USD')$$) = '22023');
select t.ok('a fee above the amount is refused', t.err($$select public.fill_payment_fee('S-USD', 2500, 2501, 'USD')$$) = '22023');
select t.ok('no fee is refused', t.err($$select public.fill_payment_fee('S-USD', 2500, null, 'USD')$$) = '22023');
select t.ok('a fee of $0 from PayPal is stored', public.fill_payment_fee('S-USD', 2500, 0, 'USD') = 1 and t.fee('S-USD', 'payment') = 0);
select t.ok('nothing but fees changed: every amount, date, person and tier is as it was', t.untouched());
select t.ok('the queue is empty once every fee is in', t.queue() = '');

-- ---------- sales PayPal gave no fee for go to the back ----------
insert into public.payments (subscription_id, kind, amount_cents, currency, paid_at, paypal_transaction_id) values
  ('20000000-0000-0000-0000-000000000001', 'payment', 2500, 'CAD', '2026-11-11T15:00:00Z', 'S-Q1'),
  ('20000000-0000-0000-0000-000000000001', 'payment', 2500, 'CAD', '2026-11-12T15:00:00Z', 'S-Q2'),
  ('20000000-0000-0000-0000-000000000001', 'payment', 2500, 'CAD', '2026-11-13T15:00:00Z', 'S-Q3');
select t.ok('oldest first', t.queue() = 'S-Q1,S-Q2,S-Q3');
select public.mark_payment_fees_checked(array['S-Q1', 'S-HASFEE', 'R-1']);
select t.ok('one asked about goes behind the ones never asked about', t.queue() = 'S-Q2,S-Q3,S-Q1');
select t.ok('only sales still missing a fee are marked', (select fee_checked_at is null from public.payments where paypal_transaction_id = 'S-HASFEE')
  and (select fee_checked_at is null from public.payments where paypal_transaction_id = 'R-1'));
select t.ok('marking changes no fee', t.fee('S-Q1', 'payment') is null and t.fee('S-HASFEE', 'payment') = 103);

-- ---------- a half-filled gift sale is left alone ----------
insert into public.subscriptions (id, paypal_subscription_id, paypal_plan_id, tier_id, status, gifts_membership, expected_amount_cents)
values ('20000000-0000-0000-0000-000000000004', 'I-HALF', 'P-2', '40000000-0000-0000-0000-000000000001', 'cancelled', true, 5000);
select public.record_gift_sale('20000000-0000-0000-0000-000000000004', 'S-HALF', 5000, null, 'CAD', '2026-11-14T15:00:00Z');
update public.payments set fee_cents = 88 where paypal_transaction_id = 'S-HALF' and kind = 'gift';
select t.ok('a sale with a fee on one row only isn''t asked about', t.queue() = 'S-Q2,S-Q3,S-Q1');
select t.ok('and isn''t filled', public.fill_payment_fee('S-HALF', 5000, 175, 'CAD') = 0 and t.fee('S-HALF', 'payment') is null and t.fee('S-HALF', 'gift') = 88);

-- ---------- who may call ----------
select t.ok('the service role can call all three', has_function_privilege('service_role', 'public.payments_missing_fee(integer)', 'execute')
  and has_function_privilege('service_role', 'public.fill_payment_fee(text, integer, integer, text)', 'execute')
  and has_function_privilege('service_role', 'public.mark_payment_fees_checked(text[])', 'execute'));
set role anon;
select t.ok('the public can''t read the queue', t.err($$select * from public.payments_missing_fee(5)$$) = '42501');
select t.ok('the public can''t fill a fee', t.err($$select public.fill_payment_fee('S-Q1', 2500, 50, 'CAD')$$) = '42501');
select t.ok('the public can''t mark', t.err($$select public.mark_payment_fees_checked(array['S-Q1'])$$) = '42501');
reset role;
select t.sign_in();
select t.ok('an admin can''t read the queue', t.err($$select * from public.payments_missing_fee(5)$$) = '42501');
select t.ok('an admin can''t fill a fee', t.err($$select public.fill_payment_fee('S-Q1', 2500, 50, 'CAD')$$) = '42501');
select t.ok('an admin can''t mark', t.err($$select public.mark_payment_fees_checked(array['S-Q1'])$$) = '42501');
reset role;
select t.ok('nothing was filled by the refused calls', t.fee('S-Q1', 'payment') is null);

do $$ begin raise notice 'ALL PAYMENT FEE FILL TESTS PASSED'; end $$;
