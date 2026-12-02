-- Tests for 20261202002200_gift_plans.sql, 20261202002210_gift_payments.sql and, half way through,
-- supabase/after-deploy/20261202002290_gift_keys.sql. Each check raises if it fails.
-- Part one is the database between applying the migrations and deploying the code: the deployed webhook's and planFor's
-- calls, in PostgREST's shape (insert of the listed columns from json_populate_recordset, on conflict ... do nothing),
-- must work exactly as before. Part two is after the deploy.

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a1', 'ada@example.org');
insert into public.people (id, email, first_name, last_name, user_id) values
  ('10000000-0000-0000-0000-0000000000a1', 'ada@example.org', 'Ada', 'Admin', '00000000-0000-0000-0000-0000000000a1'),
  ('10000000-0000-0000-0000-0000000000b1', 'old@example.org', 'Ola', 'Old', null),
  ('10000000-0000-0000-0000-0000000000c1', 'cash@example.org', 'Cam', 'Cash', null);
insert into public.admins (person_id) values ('10000000-0000-0000-0000-0000000000a1');
insert into public.tiers (id, name, price_cad, position) values
  ('40000000-0000-0000-0000-000000000025', 'Zz Supporter', 25, 25),
  ('40000000-0000-0000-0000-000000000007', 'Zz Odd', 7, 26);
insert into public.memberships (person_id, tier_id) values
  ('10000000-0000-0000-0000-0000000000b1', '40000000-0000-0000-0000-000000000025'),
  ('10000000-0000-0000-0000-0000000000c1', '40000000-0000-0000-0000-000000000007');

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
grant execute on all functions in schema t to public;

-- The deployed webhook's sale upsert (saleCompleted) and refund upsert (moneyBack), exactly as PostgREST runs them.
create function t.old_sale(p_row jsonb) returns text language plpgsql as $$
begin
  insert into public.payments (person_id, subscription_id, tier_id, kind, amount_cents, fee_cents, currency, paid_at, paypal_transaction_id)
  select person_id, subscription_id, tier_id, kind, amount_cents, fee_cents, currency, paid_at, paypal_transaction_id
  from json_populate_recordset(null::public.payments, jsonb_build_array(p_row)::json)
  on conflict (paypal_transaction_id) do nothing;
  return 'ok';
exception when others then
  return sqlstate;
end;
$$;
create function t.old_refund(p_row jsonb) returns text language plpgsql as $$
begin
  insert into public.payments (person_id, subscription_id, tier_id, kind, amount_cents, currency, paid_at, paypal_transaction_id)
  select person_id, subscription_id, tier_id, kind, amount_cents, currency, paid_at, paypal_transaction_id
  from json_populate_recordset(null::public.payments, jsonb_build_array(p_row)::json)
  on conflict (paypal_transaction_id) do nothing;
  return 'ok';
exception when others then
  return sqlstate;
end;
$$;
-- The main branch's webhook, before payments.tier_id: no tier_id column in the call.
create function t.oldest_sale(p_row jsonb) returns text language plpgsql as $$
begin
  insert into public.payments (person_id, subscription_id, kind, amount_cents, fee_cents, currency, paid_at, paypal_transaction_id)
  select person_id, subscription_id, kind, amount_cents, fee_cents, currency, paid_at, paypal_transaction_id
  from json_populate_recordset(null::public.payments, jsonb_build_array(p_row)::json)
  on conflict (paypal_transaction_id) do nothing;
  return 'ok';
exception when others then
  return sqlstate;
end;
$$;
-- The new webhook's one-row upsert (sales and refunds that aren't split), with needs_review only when flagged.
create function t.new_sale(p_row jsonb) returns text language plpgsql as $$
begin
  insert into public.payments (person_id, subscription_id, tier_id, kind, amount_cents, fee_cents, currency, paid_at, paypal_transaction_id, needs_review)
  select person_id, subscription_id, tier_id, kind, amount_cents, fee_cents, currency, paid_at, paypal_transaction_id, coalesce(needs_review, false)
  from json_populate_recordset(null::public.payments, jsonb_build_array(p_row)::json)
  on conflict (paypal_transaction_id, kind) do nothing;
  return 'ok';
exception when others then
  return sqlstate;
end;
$$;
-- planFor's tier_plans upsert: the deployed one, and the new one with includes_gift.
create function t.old_plan(p_tier uuid, p_price integer, p_id text) returns text language plpgsql as $$
begin
  insert into public.tier_plans (tier_id, price_cad, live, paypal_plan_id)
  select tier_id, price_cad, live, paypal_plan_id
  from json_populate_recordset(null::public.tier_plans, jsonb_build_array(jsonb_build_object('tier_id', p_tier, 'price_cad', p_price, 'live', false, 'paypal_plan_id', p_id))::json)
  on conflict (tier_id, price_cad, live) do nothing;
  return 'ok';
exception when others then
  return sqlstate;
end;
$$;
create function t.new_plan(p_tier uuid, p_price integer, p_gift boolean, p_id text) returns text language plpgsql as $$
begin
  insert into public.tier_plans (tier_id, price_cad, live, paypal_plan_id, includes_gift)
  values (p_tier, p_price, false, p_id, p_gift)
  on conflict (tier_id, price_cad, live, includes_gift) do nothing;
  return 'ok';
exception when others then
  return sqlstate;
end;
$$;
create function t.sub(p_paypal text) returns uuid language sql as $$ select id from public.subscriptions where paypal_subscription_id = p_paypal $$;
create function t.rows(p_txn text) returns bigint language sql as $$ select count(*) from public.payments where paypal_transaction_id = p_txn $$;
create function t.notes(p_type text) returns bigint language sql as $$ select count(*) from public.admin_notifications where type = p_type $$;
grant execute on all functions in schema t to public;

-- ======================= part one: migrations applied, the old code still running =======================

select t.ok('gifts are not ready before the after-deploy step', not public.gifts_ready());

-- A subscription from before: no tier, no expected amount, not a gift.
insert into public.subscriptions (id, person_id, paypal_subscription_id, paypal_plan_id, status, next_billing_at)
values ('20000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-0000000000b1', 'I-OLD', 'P-OLD', 'active', now() + interval '1 year');
select t.ok('an existing subscription has no expected amount and no gift',
  (select expected_amount_cents is null and not gifts_membership from public.subscriptions where paypal_subscription_id = 'I-OLD'));

-- planFor as deployed: a new plan for a tier and price.
select t.ok('old planFor upsert works', t.old_plan('40000000-0000-0000-0000-000000000025', 25, 'P-25') = 'ok');
select t.ok('old planFor upsert again adds nothing', t.old_plan('40000000-0000-0000-0000-000000000025', 25, 'P-25-AGAIN') = 'ok'
  and (select count(*) = 1 from public.tier_plans where tier_id = '40000000-0000-0000-0000-000000000025'));
select t.ok('the old plan is not a gift plan', (select not includes_gift from public.tier_plans where paypal_plan_id = 'P-25'));
select t.ok('old planFor lookup still finds one row', (select count(*) = 1 from public.tier_plans
  where tier_id = '40000000-0000-0000-0000-000000000025' and price_cad = 25 and live = false));

-- begin_join as deployed: named arguments, no p_gift.
select t.ok('old begin_join call works', public.begin_join(p_paypal_subscription_id => 'I-NEW1', p_paypal_plan_id => 'P-25',
  p_tier_id => '40000000-0000-0000-0000-000000000025', p_first_name => 'Nia', p_last_name => 'New', p_email => 'nia@example.org'));
select t.ok('it saves the expected amount from the plan, not a gift', (select expected_amount_cents = 2500 and not gifts_membership
  and tier_id = '40000000-0000-0000-0000-000000000025' from public.subscriptions where paypal_subscription_id = 'I-NEW1'));
select t.ok('a gift join is refused before the after-deploy step', t.err($$select public.begin_join('I-G0', 'P-25',
  '40000000-0000-0000-0000-000000000025', 'Gi', 'Gift', 'g0@example.org', p_gift => true)$$) = '22023');
select t.ok('a gift plan cannot be saved yet by any planFor', t.new_plan('40000000-0000-0000-0000-000000000025', 25, true, 'P-25-G0') = '23505'
  and not exists (select 1 from public.tier_plans where includes_gift));

-- The deployed webhook: a renewal on the old subscription, a replay, a later delivery with the fee, a refund.
select t.ok('old sale upsert works', t.old_sale(jsonb_build_object('person_id', '10000000-0000-0000-0000-0000000000b1',
  'subscription_id', '20000000-0000-0000-0000-0000000000b1', 'tier_id', null, 'kind', 'payment', 'amount_cents', 2500, 'fee_cents', null,
  'currency', 'CAD', 'paid_at', now(), 'paypal_transaction_id', 'S-OLD-1')) = 'ok');
select t.ok('old sale replay adds nothing', t.old_sale(jsonb_build_object('person_id', '10000000-0000-0000-0000-0000000000b1',
  'subscription_id', '20000000-0000-0000-0000-0000000000b1', 'kind', 'payment', 'amount_cents', 2500, 'fee_cents', 103,
  'currency', 'CAD', 'paid_at', now(), 'paypal_transaction_id', 'S-OLD-1')) = 'ok' and t.rows('S-OLD-1') = 1);
update public.payments set fee_cents = 103 where paypal_transaction_id = 'S-OLD-1' and kind = 'payment' and fee_cents is null;
select t.ok('the old row is today''s row: one payment, tier from the subscription trigger, not flagged',
  (select count(*) = 1 and bool_and(kind = 'payment' and amount_cents = 2500 and fee_cents = 103 and method = 'online' and not needs_review)
   from public.payments where paypal_transaction_id = 'S-OLD-1'));
select t.ok('one payment received', t.notes('paymentReceived') = 1
  and (select (data ->> 'amount')::int = 2500 from public.admin_notifications where type = 'paymentReceived'));
select t.ok('main''s webhook shape (no tier_id) works too', t.oldest_sale(jsonb_build_object('person_id', '10000000-0000-0000-0000-0000000000b1',
  'subscription_id', '20000000-0000-0000-0000-0000000000b1', 'kind', 'payment', 'amount_cents', 2500, 'fee_cents', 103,
  'currency', 'CAD', 'paid_at', now(), 'paypal_transaction_id', 'S-OLD-2')) = 'ok' and t.rows('S-OLD-2') = 1);
select t.ok('old refund upsert works', t.old_refund(jsonb_build_object('person_id', '10000000-0000-0000-0000-0000000000b1',
  'subscription_id', '20000000-0000-0000-0000-0000000000b1', 'kind', 'refund', 'amount_cents', -2500,
  'currency', 'CAD', 'paid_at', now(), 'paypal_transaction_id', 'R-OLD-2')) = 'ok' and t.rows('R-OLD-2') = 1);
select t.ok('old reversal upsert works, and its replay adds nothing', t.old_refund(jsonb_build_object('person_id', '10000000-0000-0000-0000-0000000000b1',
  'kind', 'reversal', 'amount_cents', -2500, 'currency', 'CAD', 'paid_at', now(), 'paypal_transaction_id', 'V-OLD-1')) = 'ok'
  and t.old_refund(jsonb_build_object('kind', 'reversal', 'amount_cents', -2500, 'currency', 'CAD', 'paid_at', now(),
  'paypal_transaction_id', 'V-OLD-1')) = 'ok' and t.rows('V-OLD-1') = 1);
select t.ok('one refunds notification each', t.notes('refunds') = 2);
select t.ok('an unknown subscription''s sale is saved unmatched', t.old_sale(jsonb_build_object('kind', 'payment', 'amount_cents', 1000,
  'fee_cents', 59, 'currency', 'CAD', 'paid_at', now(), 'paypal_transaction_id', 'S-ORPHAN')) = 'ok' and t.notes('paymentUnmatched') = 1);

-- Rows shaped like production's: every kind and sign the old checks allowed still fit the new ones.
select t.ok('prod-shaped rows all pass the new checks', t.old_sale(jsonb_build_object('kind', 'payment', 'amount_cents', 0, 'fee_cents', 0,
  'currency', 'CAD', 'paid_at', now(), 'paypal_transaction_id', 'S-ZERO')) = 'ok'
  and t.old_sale(jsonb_build_object('kind', 'payment', 'amount_cents', 1999, 'fee_cents', null, 'currency', 'USD', 'paid_at', now(),
  'paypal_transaction_id', 'S-USD')) = 'ok'
  and t.old_refund(jsonb_build_object('kind', 'refund', 'amount_cents', -1, 'currency', 'CAD', 'paid_at', now(), 'paypal_transaction_id', 'R-1')) = 'ok');
select t.ok('the old checks'' refusals still refuse', t.old_sale(jsonb_build_object('kind', 'payment', 'amount_cents', -5,
  'currency', 'CAD', 'paid_at', now(), 'paypal_transaction_id', 'S-NEG')) = '23514'
  and t.old_refund(jsonb_build_object('kind', 'refund', 'amount_cents', 5, 'currency', 'CAD', 'paid_at', now(), 'paypal_transaction_id', 'R-POS')) = '23514');

-- The new code's one-row upsert also works before the after-deploy step (both keys exist).
select t.ok('new one-row upsert works in part one', t.new_sale(jsonb_build_object('person_id', '10000000-0000-0000-0000-0000000000b1',
  'subscription_id', '20000000-0000-0000-0000-0000000000b1', 'kind', 'payment', 'amount_cents', 2500, 'fee_cents', 103,
  'currency', 'CAD', 'paid_at', now(), 'paypal_transaction_id', 'S-NEW-1')) = 'ok'
  and t.new_sale(jsonb_build_object('kind', 'payment', 'amount_cents', 2500, 'currency', 'CAD', 'paid_at', now(),
  'paypal_transaction_id', 'S-NEW-1')) = 'ok' and t.rows('S-NEW-1') = 1);

-- A gift sale before the after-deploy step fails as a whole: nothing is written, so PayPal retries it later.
insert into public.subscriptions (id, paypal_subscription_id, paypal_plan_id, tier_id, gifts_membership, expected_amount_cents)
values ('20000000-0000-0000-0000-0000000000e0', 'I-EARLY', 'P-X', '40000000-0000-0000-0000-000000000025', true, 5000);
select t.ok('a gift sale before the keys are dropped writes nothing', t.err($$select public.record_gift_sale('20000000-0000-0000-0000-0000000000e0',
  'S-EARLY', 5000, 175, 'CAD', now())$$) = '23505' and t.rows('S-EARLY') = 0);

-- ======================= the after-deploy step =======================
\ir ../after-deploy/20261202002290_gift_keys.sql

select t.ok('gifts are ready after it', public.gifts_ready());
select t.ok('tier_plans keeps a primary key, now with includes_gift', (select array_length(conkey, 1) = 4 from pg_constraint
  where conrelid = 'public.tier_plans'::regclass and contype = 'p'));
select t.ok('old code can no longer upsert sales: deploy before this step', t.old_sale(jsonb_build_object('kind', 'payment', 'amount_cents', 1,
  'currency', 'CAD', 'paid_at', now(), 'paypal_transaction_id', 'S-LATE')) = '42P10');
select t.ok('the new one-row upsert still works and replays add nothing', t.new_sale(jsonb_build_object('person_id', '10000000-0000-0000-0000-0000000000b1',
  'subscription_id', '20000000-0000-0000-0000-0000000000b1', 'kind', 'payment', 'amount_cents', 2500, 'fee_cents', 103,
  'currency', 'CAD', 'paid_at', now(), 'paypal_transaction_id', 'S-NEW-2')) = 'ok'
  and t.new_sale(jsonb_build_object('kind', 'payment', 'amount_cents', 2500, 'currency', 'CAD', 'paid_at', now(),
  'paypal_transaction_id', 'S-NEW-2')) = 'ok' and t.rows('S-NEW-2') = 1);

-- ======================= part two: gifts =======================

select t.ok('a gift plan is saved', t.new_plan('40000000-0000-0000-0000-000000000025', 25, true, 'P-25-G') = 'ok');
select t.ok('saving it again adds nothing', t.new_plan('40000000-0000-0000-0000-000000000025', 25, true, 'P-25-G-AGAIN') = 'ok');
select t.ok('the gift plan sits beside the tier''s plan', (select count(*) = 2 from public.tier_plans where tier_id = '40000000-0000-0000-0000-000000000025'));
select t.new_plan('40000000-0000-0000-0000-000000000007', 7, true, 'P-7-G');
select t.new_plan('40000000-0000-0000-0000-000000000007', 7, false, 'P-7');

-- begin_join with a gift, and every way to tamper with it.
select t.ok('a gift join is saved', public.begin_join('I-G1', 'P-25-G', '40000000-0000-0000-0000-000000000025', 'Gia', 'Giver',
  'gia@example.org', p_gift => true));
select t.ok('it gifts and expects twice the price', (select gifts_membership and expected_amount_cents = 5000 and status = 'pending' and person_id is null
  from public.subscriptions where paypal_subscription_id = 'I-G1'));
select t.ok('a gift on the plain plan is refused', t.err($$select public.begin_join('I-T1', 'P-25', '40000000-0000-0000-0000-000000000025',
  'Tam', 'Per', 'tam@example.org', p_gift => true)$$) = '22023');
select t.ok('the gift plan without the gift is refused', t.err($$select public.begin_join('I-T2', 'P-25-G', '40000000-0000-0000-0000-000000000025',
  'Tam', 'Per', 'tam@example.org')$$) = '22023');
select t.ok('another tier''s gift plan is refused', t.err($$select public.begin_join('I-T3', 'P-7-G', '40000000-0000-0000-0000-000000000025',
  'Tam', 'Per', 'tam@example.org', p_gift => true)$$) = '22023');
select t.ok('an unknown plan with a gift is refused', t.err($$select public.begin_join('I-T4', 'P-NOPE', '40000000-0000-0000-0000-000000000025',
  'Tam', 'Per', 'tam@example.org', p_gift => true)$$) = '22023');
select t.ok('nothing saved for the tampered ones', not exists (select 1 from public.subscriptions where paypal_subscription_id like 'I-T%')
  and not exists (select 1 from public.join_requests where email = 'tam@example.org'));
select t.ok('an unknown plan without a gift is saved as before',
  public.begin_join('I-LEGACY', 'P-NOPE', '40000000-0000-0000-0000-000000000025', 'Leg', 'Acy', 'leg@example.org'));
select t.ok('with no expected amount', (select expected_amount_cents is null and not gifts_membership from public.subscriptions where paypal_subscription_id = 'I-LEGACY'));
select t.ok('the same PayPal subscription twice is refused', t.err($$select public.begin_join('I-G1', 'P-25-G', '40000000-0000-0000-0000-000000000025',
  'Gia', 'Giver', 'gia@example.org', p_gift => true)$$) = '23505'
  and (select count(*) = 1 from public.subscriptions where paypal_subscription_id = 'I-G1'));
select t.ok('an abandoned checkout writes no person and no money', public.begin_join('I-ABANDON', 'P-25-G', '40000000-0000-0000-0000-000000000025',
  'Ab', 'Andon', 'ab@example.org', p_gift => true)
  and not exists (select 1 from public.people where email = 'ab@example.org')
  and not exists (select 1 from public.payments where subscription_id = t.sub('I-ABANDON')));

-- The sale arrives before PayPal says the subscription is active: two rows, no person yet.
select public.record_gift_sale(t.sub('I-G1'), 'S-G1', 5000, 175, 'CAD', now());
select t.ok('a gift sale is two rows', t.rows('S-G1') = 2);
select t.ok('their own share has the tier and fee 87', (select amount_cents = 2500 and fee_cents = 87 and tier_id = '40000000-0000-0000-0000-000000000025'
  and method = 'online' and not needs_review from public.payments where paypal_transaction_id = 'S-G1' and kind = 'payment'));
select t.ok('the gift share has no tier and fee 88', (select amount_cents = 2500 and fee_cents = 88 and tier_id is null
  from public.payments where paypal_transaction_id = 'S-G1' and kind = 'gift'));
select t.ok('fees add up to PayPal''s', (select sum(fee_cents) = 175 and sum(amount_cents) = 5000 from public.payments where paypal_transaction_id = 'S-G1'));
select t.ok('a replayed sale adds nothing', t.err($$select public.record_gift_sale(t.sub('I-G1'), 'S-G1', 5000, 175, 'CAD', now())$$) = 'ok'
  and t.rows('S-G1') = 2);
select t.ok('no notification for the gift row', not exists (select 1 from public.admin_notifications
  where group_key like '%' || (select id from public.payments where paypal_transaction_id = 'S-G1' and kind = 'gift')::text));
select t.ok('one unmatched notification for the charge, for the whole amount', (select (data ->> 'amount')::int = 5000 from public.admin_notifications where type = 'paymentUnmatched'
       and group_key = 'paymentUnmatched:' || (select id from public.payments where paypal_transaction_id = 'S-G1' and kind = 'payment')));
select t.ok('complete_join joins them', public.complete_join('I-G1', now() + interval '1 year') = 'joined');
select t.ok('and links both rows', (select count(*) = 2 from public.payments p join public.people q on q.id = p.person_id
       where p.paypal_transaction_id = 'S-G1' and q.email = 'gia@example.org'));
select t.ok('the gift row still has no tier, the member has the tier', (select tier_id is null from public.payments where paypal_transaction_id = 'S-G1' and kind = 'gift')
  and (select m.tier_id = '40000000-0000-0000-0000-000000000025' from public.memberships m join public.people q on q.id = m.person_id
       where q.email = 'gia@example.org'));
select t.ok('the end date comes from PayPal''s billing date, as for any join', (select m.ends_at = ((now() + interval '1 year') at time zone 'America/Toronto')::date
  from public.memberships m join public.people q on q.id = m.person_id where q.email = 'gia@example.org'));

-- A renewal of a member who gifts: one payment received for the charge.
select public.record_gift_sale(t.sub('I-G1'), 'S-G2', 5000, 175, 'CAD', now());
select t.ok('a renewal is one payment received for $50', (select count(*) = 1 and bool_and((data ->> 'amount')::int = 5000)
  from public.admin_notifications where type = 'paymentReceived'
  and group_key = 'paymentReceived:' || (select id from public.payments where paypal_transaction_id = 'S-G2' and kind = 'payment'))
  and (select count(*) = 0 from public.admin_notifications where group_key = 'paymentReceived:' ||
       (select id from public.payments where paypal_transaction_id = 'S-G2' and kind = 'gift')));
select t.ok('a gift row never makes a refunds notification', t.notes('refunds') = 2);

-- Awkward prices and fees: $7 doubled, fee 71 (35.5 each: the gift gets 36), fee 1, and the fee arriving later.
insert into public.subscriptions (id, person_id, paypal_subscription_id, paypal_plan_id, tier_id, status, gifts_membership, expected_amount_cents)
values ('20000000-0000-0000-0000-0000000000c1', '10000000-0000-0000-0000-0000000000c1', 'I-ODD', 'P-7-G', '40000000-0000-0000-0000-000000000007',
  'active', true, 1400);
select public.record_gift_sale(t.sub('I-ODD'), 'S-ODD-1', 1400, 71, 'CAD', now());
select t.ok('fee 71 splits 36 to the gift, 35 to their own', (select fee_cents = 36 from public.payments where paypal_transaction_id = 'S-ODD-1' and kind = 'gift')
  and (select fee_cents = 35 from public.payments where paypal_transaction_id = 'S-ODD-1' and kind = 'payment'));
select public.record_gift_sale(t.sub('I-ODD'), 'S-ODD-2', 1400, 1, 'CAD', now());
select t.ok('fee 1 splits 1 and 0', (select sum(fee_cents) = 1 and min(fee_cents) = 0 from public.payments where paypal_transaction_id = 'S-ODD-2'));
select public.record_gift_sale(t.sub('I-ODD'), 'S-ODD-3', 1400, null, 'CAD', now());
select t.ok('no fee yet: both null', (select bool_and(fee_cents is null) from public.payments where paypal_transaction_id = 'S-ODD-3'));
select public.record_gift_sale(t.sub('I-ODD'), 'S-ODD-3', 1400, 59, 'CAD', now());
select t.ok('a later delivery fills both fees, split', (select sum(fee_cents) = 59 and count(*) = 2 from public.payments where paypal_transaction_id = 'S-ODD-3')
  and (select fee_cents = 30 from public.payments where paypal_transaction_id = 'S-ODD-3' and kind = 'gift'));
select public.record_gift_sale(t.sub('I-ODD'), 'S-ODD-3', 1400, 99, 'CAD', now());
select t.ok('a fee is never overwritten', (select sum(fee_cents) = 59 from public.payments where paypal_transaction_id = 'S-ODD-3'));
select t.ok('gift rows of a cash member''s PayPal charge don''t move their tier', (select tier_id = '40000000-0000-0000-0000-000000000007'
  from public.memberships where person_id = '10000000-0000-0000-0000-0000000000c1'));

-- Amount or currency not what the subscription expects: the function refuses; the webhook writes one flagged row.
select t.ok('a short amount is refused by the split', t.err($$select public.record_gift_sale(t.sub('I-ODD'), 'S-MIS', 700, 30, 'CAD', now())$$) = '22023'
  and t.rows('S-MIS') = 0);
select t.ok('another currency is refused by the split', t.err($$select public.record_gift_sale(t.sub('I-ODD'), 'S-USD2', 1400, 30, 'USD', now())$$) = '22023');
select t.ok('a subscription that doesn''t gift is refused by the split', t.err($$select public.record_gift_sale('20000000-0000-0000-0000-0000000000b1',
  'S-NOTGIFT', 5000, 30, 'CAD', now())$$) = '22023');
select t.ok('the webhook''s flagged row: one, unsplit, with the tier', t.new_sale(jsonb_build_object('person_id', '10000000-0000-0000-0000-0000000000c1',
  'subscription_id', '20000000-0000-0000-0000-0000000000c1', 'tier_id', '40000000-0000-0000-0000-000000000007', 'kind', 'payment', 'amount_cents', 700,
  'fee_cents', 30, 'currency', 'CAD', 'paid_at', now(), 'paypal_transaction_id', 'S-MIS', 'needs_review', true)) = 'ok');
select t.ok('flagged, unsplit', (select count(*) = 1 and bool_and(needs_review and kind = 'payment') from public.payments where paypal_transaction_id = 'S-MIS'));

-- Refunds and chargebacks of a split sale.
select public.record_gift_money_back('R-G1', 'S-G1', 'refund', -5000, 'CAD', now());
select t.ok('a full refund is two negative rows', (select amount_cents = -2500 and tier_id = '40000000-0000-0000-0000-000000000025'
  from public.payments where paypal_transaction_id = 'R-G1' and kind = 'refund')
  and (select amount_cents = -2500 and tier_id is null from public.payments where paypal_transaction_id = 'R-G1' and kind = 'gift'));
select t.ok('on the giver', (select count(*) = 2 from public.payments p join public.people q on q.id = p.person_id
  where p.paypal_transaction_id = 'R-G1' and q.email = 'gia@example.org'));
select t.ok('one refunds notification, for the whole amount', t.notes('refunds') = 3
  and (select (data ->> 'amount')::int = 5000 from public.admin_notifications where type = 'refunds'
       and group_key = 'refunds:' || (select id from public.payments where paypal_transaction_id = 'R-G1' and kind = 'refund')));
select public.record_gift_money_back('R-G1', 'S-G1', 'refund', -5000, 'CAD', now());
select t.ok('a replayed refund adds nothing', t.rows('R-G1') = 2 and t.notes('refunds') = 3);
select public.record_gift_money_back('V-ODD', 'S-ODD-1', 'reversal', -1001, 'CAD', now());
select t.ok('a partial chargeback splits to the cent: gift 501, their own 500', (select amount_cents = -501 from public.payments where paypal_transaction_id = 'V-ODD' and kind = 'gift')
  and (select amount_cents = -500 and tier_id = '40000000-0000-0000-0000-000000000007' from public.payments where paypal_transaction_id = 'V-ODD' and kind = 'reversal'));
select public.record_gift_money_back('V-ODD-2', 'S-ODD-2', 'reversal', -1, 'CAD', now());
select t.ok('a 1 cent chargeback is one row (the gift''s half rounds up), never a $0 row', t.rows('V-ODD-2') = 1
  and not exists (select 1 from public.payments where amount_cents = 0 and kind <> 'payment'));
select t.ok('a refund before its sale is refused by the split (the webhook records it as one row, as today)',
  t.err($$select public.record_gift_money_back('R-EARLY', 'S-NOT-YET', 'refund', -5000, 'CAD', now())$$) = '22023' and t.rows('R-EARLY') = 0);
select t.ok('a refund of a sale that wasn''t split is refused by the split', t.err($$select public.record_gift_money_back('R-X', 'S-OLD-1', 'refund', -2500, 'CAD', now())$$) = '22023');
select t.ok('only refund or reversal', t.err($$select public.record_gift_money_back('R-Y', 'S-G2', 'payment', -2500, 'CAD', now())$$) = '22023');
select t.ok('a gift row can''t have a tier', t.err($$insert into public.payments (kind, amount_cents, currency, paid_at, paypal_transaction_id, tier_id)
  values ('gift', 100, 'CAD', now(), 'S-T', '40000000-0000-0000-0000-000000000007')$$) = '23514');
select t.ok('a gift row can''t be $0', t.err($$insert into public.payments (kind, amount_cents, currency, paid_at, paypal_transaction_id)
  values ('gift', 0, 'CAD', now(), 'S-Z')$$) = '23514');

-- Match: an unmatched gift sale is matched as a whole charge.
insert into public.subscriptions (id, paypal_subscription_id, paypal_plan_id, tier_id, status, gifts_membership, expected_amount_cents)
values ('20000000-0000-0000-0000-0000000000f1', 'I-STRAY', 'P-25-G', '40000000-0000-0000-0000-000000000025', 'cancelled', true, 5000);
select public.record_gift_sale('20000000-0000-0000-0000-0000000000f1', 'S-STRAY', 5000, 175, 'CAD', now());
select t.sign_in();
select public.assign_payment((select id from public.payments where paypal_transaction_id = 'S-STRAY' and kind = 'payment'), '10000000-0000-0000-0000-0000000000c1');
reset role;
select t.ok('matching the payment matches its gift row too', (select count(*) = 2 from public.payments where paypal_transaction_id = 'S-STRAY'
  and person_id = '10000000-0000-0000-0000-0000000000c1'));
select t.ok('the gift row gets no tier; the payment keeps its own', (select tier_id is null from public.payments where paypal_transaction_id = 'S-STRAY' and kind = 'gift')
  and (select tier_id = '40000000-0000-0000-0000-000000000025' from public.payments where paypal_transaction_id = 'S-STRAY' and kind = 'payment'));
select t.ok('the unmatched notification is done', (select done_at is not null from public.admin_notifications
  where group_key = 'paymentUnmatched:' || (select id from public.payments where paypal_transaction_id = 'S-STRAY' and kind = 'payment')));
select t.sign_in();
select t.ok('matching it again is refused', t.err($$select public.assign_payment((select id from public.payments where paypal_transaction_id = 'S-STRAY' and kind = 'payment'),
  '10000000-0000-0000-0000-0000000000c1')$$) = '22023');
select t.ok('matching a non-gift payment still works as before', t.err($$select public.assign_payment((select id from public.payments where paypal_transaction_id = 'S-ORPHAN'),
  '10000000-0000-0000-0000-0000000000b1')$$) = 'ok');
select t.ok('PayPal gift rows can''t be edited or deleted by hand', public.update_payment((select id from public.payments where paypal_transaction_id = 'S-G2' and kind = 'gift'),
  null, 100, current_date, 'cash', null) = 'not_manual'
  and public.delete_payment((select id from public.payments where paypal_transaction_id = 'S-G2' and kind = 'gift')) = 'not_manual');
reset role;
select t.ok('the orphan took the member''s tier, as before', (select tier_id = '40000000-0000-0000-0000-000000000025' from public.payments where paypal_transaction_id = 'S-ORPHAN'));

-- Manual payments never count gift rows, and the gift rows never move the end date.
select t.ok('online gift rows don''t move a cash member''s end date', (select ends_at = ends_at_base from public.memberships
  where person_id = '10000000-0000-0000-0000-0000000000c1'));

-- Deleting a giver keeps their money in Payments.
select t.sign_in();
select public.delete_people(array[(select id from public.people where email = 'gia@example.org')]);
reset role;
select t.ok('a deleted giver''s rows stay', t.rows('S-G1') = 2 and t.rows('R-G1') = 2);

-- ---------- privileges ----------
select t.ok('new and replaced functions are security definer with an empty search_path', (select bool_and(p.prosecdef and p.proconfig = array['search_path=""'])
  from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('gifts_ready', 'begin_join', 'record_gift_sale', 'record_gift_money_back',
  'assign_payment', 'notify_payment', 'payment_tier_from_subscription')));
select t.ok('server-only functions: service_role only', (select bool_and(not has_function_privilege('anon', p.oid, 'execute')
  and not has_function_privilege('authenticated', p.oid, 'execute') and has_function_privilege('service_role', p.oid, 'execute'))
  from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('gifts_ready', 'begin_join', 'record_gift_sale', 'record_gift_money_back')));
select t.ok('assign_payment: signed-in admins, not anon', (select not has_function_privilege('anon', p.oid, 'execute') and has_function_privilege('authenticated', p.oid, 'execute')
  from pg_proc p where p.oid = 'public.assign_payment(uuid, uuid)'::regprocedure));
select t.ok('trigger functions: nobody calls them', (select bool_and(not has_function_privilege('anon', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute'))
  from pg_proc p where p.oid in ('public.notify_payment()'::regprocedure, 'public.payment_tier_from_subscription()'::regprocedure)));
select t.ok('no old begin_join left', (select count(*) = 1 from pg_proc where proname = 'begin_join' and pronamespace = 'public'::regnamespace));

select 'ALL GIFTED MEMBERSHIPS TESTS PASSED';
