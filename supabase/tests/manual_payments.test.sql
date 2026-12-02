-- Tests for 20261202001700_manual_payments.sql and 20261202001720_manual_payment_recompute.sql: record_manual_payment,
-- update_payment, delete_payment, and the end date and tier worked out again after each. Each check raises if it fails.
-- After each step, t.is checks the end date, the base end date, the tier and the remembered tier against values
-- written out in the test.

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'ada@example.org'),
  ('00000000-0000-0000-0000-0000000000a2', 'bea@example.org'),
  ('00000000-0000-0000-0000-0000000000b1', 'user@example.org');
insert into public.people (id, email, first_name, last_name, user_id) values
  ('10000000-0000-0000-0000-0000000000a1', 'ada@example.org', 'Ada', 'Admin', '00000000-0000-0000-0000-0000000000a1'),
  ('10000000-0000-0000-0000-0000000000a2', 'bea@example.org', 'Bea', 'Admin', '00000000-0000-0000-0000-0000000000a2'),
  ('10000000-0000-0000-0000-0000000000b1', 'user@example.org', 'Uma', 'User', '00000000-0000-0000-0000-0000000000b1');
insert into public.admins (person_id) values ('10000000-0000-0000-0000-0000000000a1'), ('10000000-0000-0000-0000-0000000000a2');
insert into public.tiers (id, name, price_cad, position, archived_at) values
  ('40000000-0000-0000-0000-000000000001', 'Bronze T', 10, 1, null),
  ('40000000-0000-0000-0000-000000000002', 'Silver T', 25, 2, null),
  ('40000000-0000-0000-0000-000000000003', 'Gold T', 50, 3, null),
  ('40000000-0000-0000-0000-000000000004', 'Retired T', 15, 4, now()),
  ('40000000-0000-0000-0000-000000000009', 'Patron T', 100, 9, null);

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
create function t.ends(p uuid) returns date language sql security definer as $$ select ends_at from public.memberships where person_id = p $$;
create function t.tier(p uuid) returns text language sql security definer as $$
  select case when m.person_id is null then '(not a member)' else coalesce(tr.name, '(none)') end
  from (select 1) one left join public.memberships m on m.person_id = p left join public.tiers tr on tr.id = m.tier_id $$;
create function t.tier_events(p uuid) returns integer language sql security definer as $$
  select count(*)::integer from public.member_events where person_id = p and kind = 'tier_chosen' $$;
create function t.d12() returns date language sql stable as $$ select (t.today() + interval '12 months')::date $$;
-- The membership as it is now, checked field by field against the values written out in each test.
create function t.is(p_label text, p uuid, p_ends date, p_base_ends date, p_tier text, p_tier_before text, p_flag boolean)
returns void language plpgsql security definer as $$
declare
  got text;
  want text := format('ends %s, ends_at_base %s, tier %s, tier_before_manual %s, tier_set_by_manual %s', p_ends, p_base_ends, coalesce(p_tier, 'none'), coalesce(p_tier_before, 'none'), p_flag);
begin
  select format('ends %s, ends_at_base %s, tier %s, tier_before_manual %s, tier_set_by_manual %s', m.ends_at, m.ends_at_base,
      coalesce(tr.name, 'none'), coalesce(tb.name, 'none'), m.tier_set_by_manual)
    into got
  from public.memberships m left join public.tiers tr on tr.id = m.tier_id left join public.tiers tb on tb.id = m.tier_before_manual
  where m.person_id = p;
  if got is distinct from want then
    raise exception 'FAIL % (got: %; want: %)', p_label, coalesce(got, 'not a member'), want;
  end if;
  raise notice 'ok  % [%]', p_label, want;
end;
$$;
create function t.rec(p_person uuid, p_cents integer, p_on date, p_method text, p_tier uuid, p_note text) returns uuid
language sql as $$ select public.record_manual_payment(p_person, p_cents, p_on, p_method, p_tier, p_note) $$;
create function t.upd(p_payment uuid, p_tier uuid, p_cents integer, p_on date, p_method text, p_note text) returns text
language sql as $$ select public.update_payment(p_payment, p_tier, p_cents, p_on, p_method, p_note) $$;
-- A member who joined on a given day (Toronto noon, or now if that is later today).
create function t.member(p uuid, p_email text, p_joined date, p_tier uuid) returns void language sql security definer as $$
  insert into public.people (id, email, first_name, last_name) values (p, p_email, 'Test', 'Person');
  insert into public.memberships (person_id, tier_id, join_emails, joined_at) values (p, p_tier, false, least(now(), (p_joined + time '12:00') at time zone 'America/Toronto'));
$$;
create table t.ids (name text primary key, id uuid);
create function t.id(p_name text) returns uuid language sql as $$ select id from t.ids where name = p_name $$;
grant all on t.ids to public;
grant execute on all functions in schema t to public;

-- People used below. Joined dates are fixed so the 12-month dates can be written out.
select t.member('20000000-0000-0000-0000-000000000001', 'mem@example.org', '2026-03-01', '40000000-0000-0000-0000-000000000001');
select t.member('20000000-0000-0000-0000-000000000002', 'can@example.org', '2026-03-01', null);
select t.member('20000000-0000-0000-0000-000000000004', 'pat@example.org', '2026-03-01', '40000000-0000-0000-0000-000000000001');
insert into public.people (id, email, first_name, last_name) values ('20000000-0000-0000-0000-000000000003', 'never@example.org', 'Nev', 'Never');
insert into public.memberships (person_id, join_emails) values ('10000000-0000-0000-0000-0000000000a2', false);
select public.end_membership('20000000-0000-0000-0000-000000000002', 'admin');

-- ======================================================================== who may call them
select t.ok('privileges: anon can''t execute any of the three', not has_function_privilege('anon', 'public.record_manual_payment(uuid, integer, date, text, uuid, text)', 'execute')
  and not has_function_privilege('anon', 'public.update_payment(uuid, uuid, integer, date, text, text, jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.delete_payment(uuid)', 'execute'));
select t.ok('privileges: public has no execute either', not exists (
  select 1 from pg_proc p, aclexplode(p.proacl) a
  where p.proname in ('record_manual_payment', 'update_payment', 'delete_payment', 'recompute_membership', 'has_live_subscription', 'payment_tier_from_subscription')
    and a.grantee = 0));
select t.ok('privileges: signed-in users can execute the three (the admin check is inside)', has_function_privilege('authenticated', 'public.record_manual_payment(uuid, integer, date, text, uuid, text)', 'execute')
  and has_function_privilege('authenticated', 'public.update_payment(uuid, uuid, integer, date, text, text, jsonb)', 'execute')
  and has_function_privilege('authenticated', 'public.delete_payment(uuid)', 'execute'));
select t.ok('privileges: the old update_payment signature is gone', not exists (select 1 from pg_proc where proname = 'update_payment' and pronargs = 6));
select t.ok('privileges: the helpers aren''t callable by the app', not has_function_privilege('authenticated', 'public.recompute_membership(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.recompute_membership(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.has_live_subscription(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.payment_snapshot(public.payments)', 'execute'));
select t.ok('privileges: all of them are security definer with an empty search_path', (select count(*) = 5 from pg_proc
  where proname in ('record_manual_payment', 'update_payment', 'delete_payment', 'recompute_membership', 'has_live_subscription') and prosecdef and proconfig = array['search_path=""']));
select t.ok('privileges: payment_changes can''t be written by the app', not has_table_privilege('authenticated', 'public.payment_changes', 'insert')
  and not has_table_privilege('authenticated', 'public.payment_changes', 'update') and not has_table_privilege('anon', 'public.payment_changes', 'select'));

select t.sign_in('00000000-0000-0000-0000-0000000000b1');
select t.ok('record: a signed-in non-admin is refused', t.err($$select t.rec('20000000-0000-0000-0000-000000000001', 2500, '2026-11-01', 'cash', null, null)$$) = '42501');
select t.ok('update: a signed-in non-admin is refused', t.err($$select t.upd(gen_random_uuid(), null, 2500, '2026-11-01', 'cash', null)$$) = '42501');
select t.ok('delete: a signed-in non-admin is refused', t.err($$select public.delete_payment(gen_random_uuid())$$) = '42501');
select t.ok('a non-admin can''t read payment_changes rows', (select count(*) = 0 from public.payment_changes));
reset role;
set role anon;
select t.ok('record: anon is refused', t.err($$select public.record_manual_payment('20000000-0000-0000-0000-000000000001', 2500, '2026-11-01', 'cash', null, null)$$) = '42501');
select t.ok('update: anon is refused', t.err($$select public.update_payment(gen_random_uuid(), null, 2500, '2026-11-01', 'cash', null, null)$$) = '42501');
select t.ok('delete: anon is refused', t.err($$select public.delete_payment(gen_random_uuid())$$) = '42501');
reset role;
select t.ok('nothing was written by the refused calls', (select count(*) = 0 from public.payments) and (select count(*) = 0 from public.payment_changes));
select t.ada();
select t.ok('an admin still can''t insert payments directly (no insert policy)', t.err($$insert into public.payments (person_id, amount_cents, currency, paid_at, method) values ('20000000-0000-0000-0000-000000000001', 100, 'CAD', now(), 'cash')$$) = '42501');
reset role;

-- ======================================================================== record: what is stored
select t.ada();
insert into t.ids values ('m1', t.rec('20000000-0000-0000-0000-000000000001', 2500, '2026-11-20', 'etransfer', '40000000-0000-0000-0000-000000000002', '  Paid at the AGM  '));
reset role;
select t.ok('record: a CAD payment with no fee, no PayPal id, the method, a trimmed note, who recorded it and the tier', (select person_id = '20000000-0000-0000-0000-000000000001'
  and kind = 'payment' and amount_cents = 2500 and fee_cents = 0 and currency = 'CAD' and paypal_transaction_id is null and subscription_id is null
  and method = 'etransfer' and note = 'Paid at the AGM' and recorded_by = '10000000-0000-0000-0000-0000000000a1'
  and tier_id = '40000000-0000-0000-0000-000000000002' from public.payments where id = t.id('m1')));
select t.ok('record: paid_at is noon in Toronto on the date', (select (paid_at at time zone 'America/Toronto') = '2026-11-20 12:00' from public.payments where id = t.id('m1')));
select t.ok('record: the payment covers 12 months from its date (2027-11-20)', t.ends('20000000-0000-0000-0000-000000000001') = '2027-11-20');
select t.is('record', '20000000-0000-0000-0000-000000000001', '2027-11-20', '2027-03-01', 'Silver T', 'Bronze T', true);
select t.ok('record: its tier becomes theirs, with one tier event', t.tier('20000000-0000-0000-0000-000000000001') = 'Silver T' and t.tier_events('20000000-0000-0000-0000-000000000001') = 1);
select t.ok('record: an audit row', (select action = 'recorded' and by_person_id = '10000000-0000-0000-0000-0000000000a1' and ends_at_before = '2027-03-01'
  and ends_at_after = '2027-11-20' and tier_changed and after ->> 'amount_cents' = '2500' from public.payment_changes where payment_id = t.id('m1')));
select t.ok('record: no admin notification', (select count(*) = 0 from public.admin_notifications));

-- ======================================================================== record: refusals
select t.ada();
select t.ok('record: amount 0', t.err($$select t.rec('20000000-0000-0000-0000-000000000001', 0, '2026-11-01', 'cash', null, null)$$) = '22023:amount');
select t.ok('record: a negative amount', t.err($$select t.rec('20000000-0000-0000-0000-000000000001', -2500, '2026-11-01', 'cash', null, null)$$) = '22023:amount');
select t.ok('record: a null amount', t.err($$select t.rec('20000000-0000-0000-0000-000000000001', null, '2026-11-01', 'cash', null, null)$$) = '22023:amount');
select t.ok('record: more than an integer can''t reach it', t.err($$select public.record_manual_payment('20000000-0000-0000-0000-000000000001', 2147483648, '2026-11-01', 'cash', null, null)$$) <> 'ok');
select t.ok('record: a fraction of a cent can''t reach it', t.err($$select public.record_manual_payment('20000000-0000-0000-0000-000000000001', 12.5, '2026-11-01', 'cash', null, null)$$) <> 'ok');
select t.ok('record: online', t.err($$select t.rec('20000000-0000-0000-0000-000000000001', 2500, '2026-11-01', 'online', null, null)$$) = '22023:method');
select t.ok('record: cash_or_cheque', t.err($$select t.rec('20000000-0000-0000-0000-000000000001', 2500, '2026-11-01', 'cash_or_cheque', null, null)$$) = '22023:method');
select t.ok('record: a null method', t.err($$select t.rec('20000000-0000-0000-0000-000000000001', 2500, '2026-11-01', null, null, null)$$) = '22023:method');
select t.ok('record: tomorrow in Toronto', t.err($$select t.rec('20000000-0000-0000-0000-000000000001', 2500, t.today() + 1, 'cash', null, null)$$) = '22023:date');
select t.ok('record: a null date', t.err($$select t.rec('20000000-0000-0000-0000-000000000001', 2500, null, 'cash', null, null)$$) = '22023:date');
select t.ok('record: an impossible date can''t reach it', t.err($$select public.record_manual_payment('20000000-0000-0000-0000-000000000001', 2500, '2026-02-30', 'cash', null, null)$$) = '22008');
select t.ok('record: a note over 2,000 characters', t.err($$select t.rec('20000000-0000-0000-0000-000000000001', 2500, '2026-11-01', 'cash', null, repeat('x', 2001))$$) = '22023:note');
select t.ok('record: 2,000 two-byte characters is not too long (counted as the database counts)', t.err($$select t.rec('20000000-0000-0000-0000-000000000002', 2500, '2026-11-01', 'cash', null, repeat('é', 2000))$$) = '22023:not_member');
select t.ok('record: a cancelled person is not a member', t.err($$select t.rec('20000000-0000-0000-0000-000000000002', 2500, '2026-11-01', 'cash', null, null)$$) = '22023:not_member');
select t.ok('record: someone who never joined', t.err($$select t.rec('20000000-0000-0000-0000-000000000003', 2500, '2026-11-01', 'cash', null, null)$$) = '22023:not_member');
select t.ok('record: an admin who isn''t a member', t.err($$select t.rec('10000000-0000-0000-0000-0000000000a1', 2500, '2026-11-01', 'cash', null, null)$$) = '22023:not_member');
select t.ok('record: an unknown id', t.err($$select t.rec(gen_random_uuid(), 2500, '2026-11-01', 'cash', null, null)$$) = '22023:not_member');
select t.ok('record: a null person', t.err($$select t.rec(null, 2500, '2026-11-01', 'cash', null, null)$$) = '22023:not_member');
select t.ok('record: an unknown tier', t.err($$select t.rec('20000000-0000-0000-0000-000000000001', 2500, '2026-11-01', 'cash', gen_random_uuid(), null)$$) = '22023:tier');
select t.ok('record: a deleted tier that isn''t theirs', t.err($$select t.rec('20000000-0000-0000-0000-000000000001', 2500, '2026-11-01', 'cash', '40000000-0000-0000-0000-000000000004', null)$$) = '22023:tier');
select t.ok('record: an admin who is a member can be recorded for', t.err($$select t.rec('10000000-0000-0000-0000-0000000000a2', 2500, '2026-11-01', 'cheque', null, null)$$) = 'ok');
reset role;
select t.ok('record: the refused calls wrote nothing', (select count(*) = 2 from public.payments) and t.ends('20000000-0000-0000-0000-000000000001') = '2027-11-20');

select t.ada();
insert into t.ids values ('big', t.rec('20000000-0000-0000-0000-000000000004', 2147483647, '2026-04-01', 'cheque', null, '<script>alert(1)</script> & "quotes"'));
insert into t.ids values ('cent', t.rec('20000000-0000-0000-0000-000000000004', 1, '2000-01-01', 'cash', null, repeat('é', 2000)));
reset role;
select t.ok('record: 1 cent and the largest integer are kept exactly; HTML and 2,000 accented characters are kept as typed',
  (select array_agg(amount_cents order by amount_cents) = array[1, 2147483647] from public.payments where person_id = '20000000-0000-0000-0000-000000000004')
  and (select note = '<script>alert(1)</script> & "quotes"' from public.payments where id = t.id('big'))
  and (select length(note) = 2000 from public.payments where id = t.id('cent')));
select t.ok('record: a far-past payment adds nothing: its 12 months ended long ago', t.ends('20000000-0000-0000-0000-000000000004') = '2027-04-01');
select t.is('record far past', '20000000-0000-0000-0000-000000000004', '2027-04-01', '2027-03-01', 'Bronze T', null, false);
select t.ok('record: without a tier, their tier and tier events are untouched', t.tier('20000000-0000-0000-0000-000000000004') = 'Bronze T'
  and t.tier_events('20000000-0000-0000-0000-000000000004') = 0);

-- ======================================================================== H: a new member's first cash payment on the day they join
select t.member('20000000-0000-0000-0000-0000000000a8', 'h@example.org', t.today(), null);
select t.ada();
select t.rec('20000000-0000-0000-0000-0000000000a8', 2500, t.today(), 'cash', null, null);
reset role;
select t.ok('H: cash on the join day gives 12 months, not 24', t.ends('20000000-0000-0000-0000-0000000000a8') = (t.today() + interval '12 months')::date);
select t.is('H', '20000000-0000-0000-0000-0000000000a8', t.d12(), t.d12(), null, null, false);

-- ======================================================================== C1 (tester): two same-day payments and a back-dated one, then delete them all
select t.member('20000000-0000-0000-0000-0000000000c1', 'c1@example.org', t.today(), null);
select t.ada();
insert into t.ids values ('c1a', t.rec('20000000-0000-0000-0000-0000000000c1', 2500, t.today(), 'cash', '40000000-0000-0000-0000-000000000002', null));
insert into t.ids values ('c1b', t.rec('20000000-0000-0000-0000-0000000000c1', 2500, t.today(), 'etransfer', '40000000-0000-0000-0000-000000000002', null));
insert into t.ids values ('c1c', t.rec('20000000-0000-0000-0000-0000000000c1', 1000, '2026-06-01', 'etransfer', '40000000-0000-0000-0000-000000000001', null));
reset role;
select t.ok('C1: two same-day payments still give 12 months', t.ends('20000000-0000-0000-0000-0000000000c1') = (t.today() + interval '12 months')::date);
select t.ok('C1: a back-dated Bronze payment doesn''t change the tier (Silver)', t.tier('20000000-0000-0000-0000-0000000000c1') = 'Silver T');
select t.is('C1 after three', '20000000-0000-0000-0000-0000000000c1', t.d12(), t.d12(), 'Silver T', null, true);
select t.ada();
select public.delete_payment(t.id('c1c'));
reset role;
select t.is('C1 delete the June one', '20000000-0000-0000-0000-0000000000c1', t.d12(), t.d12(), 'Silver T', null, true);
select t.ok('C1: still Silver', t.tier('20000000-0000-0000-0000-0000000000c1') = 'Silver T');
select t.ada();
select public.delete_payment(t.id('c1a'));
reset role;
select t.is('C1 delete one of the two', '20000000-0000-0000-0000-0000000000c1', t.d12(), t.d12(), 'Silver T', null, true);
select t.ada();
select public.delete_payment(t.id('c1b'));
reset role;
select t.ok('C1: every payment deleted: 12 months from joining, no tier as before', t.ends('20000000-0000-0000-0000-0000000000c1') = (t.today() + interval '12 months')::date
  and t.tier('20000000-0000-0000-0000-0000000000c1') = '(none)');
select t.is('C1 all deleted', '20000000-0000-0000-0000-0000000000c1', t.d12(), t.d12(), null, null, false);

-- ======================================================================== C2 (tester): tier follows the newest payment through edits and deletes
select t.member('20000000-0000-0000-0000-0000000000c2', 'c2@example.org', '2026-03-01', '40000000-0000-0000-0000-000000000001');
select t.ada();
insert into t.ids values ('c2gold', t.rec('20000000-0000-0000-0000-0000000000c2', 5000, t.today(), 'cash', '40000000-0000-0000-0000-000000000003', null));
reset role;
select t.ok('C2.1: Gold', t.tier('20000000-0000-0000-0000-0000000000c2') = 'Gold T');
select t.is('C2.1', '20000000-0000-0000-0000-0000000000c2', t.d12(), '2027-03-01', 'Gold T', 'Bronze T', true);
select t.ada();
insert into t.ids values ('c2silver', t.rec('20000000-0000-0000-0000-0000000000c2', 2500, t.today(), 'cash', '40000000-0000-0000-0000-000000000002', null));
reset role;
select t.ok('C2.2: a second payment the same day: the one recorded last wins (Silver)', t.tier('20000000-0000-0000-0000-0000000000c2') = 'Silver T');
select t.ada();
select public.delete_payment(t.id('c2gold'));
reset role;
select t.ok('C2.3: delete the Gold one: Silver', t.tier('20000000-0000-0000-0000-0000000000c2') = 'Silver T');
select t.is('C2.3', '20000000-0000-0000-0000-0000000000c2', t.d12(), '2027-03-01', 'Silver T', 'Bronze T', true);
select t.ada();
insert into t.ids values ('c2bronze', t.rec('20000000-0000-0000-0000-0000000000c2', 1000, '2026-11-01', 'cash', '40000000-0000-0000-0000-000000000001', null));
reset role;
select t.ok('C2.4: a back-dated Bronze: still Silver', t.tier('20000000-0000-0000-0000-0000000000c2') = 'Silver T');
select t.is('C2.4', '20000000-0000-0000-0000-0000000000c2', t.d12(), '2027-03-01', 'Silver T', 'Bronze T', true);
select t.ada();
select t.upd(t.id('c2silver'), '40000000-0000-0000-0000-000000000002', 2500, '2026-10-01', 'cash', null);
reset role;
select t.ok('C2.5: the Silver one moved to Oct 1: Bronze (Nov 1) is newest', t.tier('20000000-0000-0000-0000-0000000000c2') = 'Bronze T');
select t.ok('C2.5: end date 12 months after Nov 1', t.ends('20000000-0000-0000-0000-0000000000c2') = '2027-11-01');
select t.is('C2.5', '20000000-0000-0000-0000-0000000000c2', '2027-11-01', '2027-03-01', 'Bronze T', 'Bronze T', true);
select t.ada();
select t.upd(t.id('c2bronze'), '40000000-0000-0000-0000-000000000003', 1000, '2026-11-01', 'cash', null);
reset role;
select t.ok('C2.6: the newest one''s tier changed to Gold: Gold', t.tier('20000000-0000-0000-0000-0000000000c2') = 'Gold T');
select t.ada();
select t.upd(t.id('c2silver'), '40000000-0000-0000-0000-000000000001', 1234, '2026-10-01', 'cheque', 'fixed');
reset role;
select t.ok('C2.7: editing the older one: still Gold', t.tier('20000000-0000-0000-0000-0000000000c2') = 'Gold T');
select t.is('C2.7', '20000000-0000-0000-0000-0000000000c2', '2027-11-01', '2027-03-01', 'Gold T', 'Bronze T', true);
select t.ada();
select public.delete_payment(t.id('c2bronze'));
reset role;
select t.ok('C2.8: delete the newest: the older one''s tier (Bronze)', t.tier('20000000-0000-0000-0000-0000000000c2') = 'Bronze T');
select t.is('C2.8', '20000000-0000-0000-0000-0000000000c2', '2027-10-01', '2027-03-01', 'Bronze T', 'Bronze T', true);
select t.ada();
select public.delete_payment(t.id('c2silver'));
reset role;
select t.ok('C2.9: every payment deleted: back to 12 months from joining and Bronze, the tier from before', t.ends('20000000-0000-0000-0000-0000000000c2') = '2027-03-01'
  and t.tier('20000000-0000-0000-0000-0000000000c2') = 'Bronze T');
select t.is('C2.9', '20000000-0000-0000-0000-0000000000c2', '2027-03-01', '2027-03-01', 'Bronze T', null, false);

-- ======================================================================== A, A2 (reviewer): a newer payment wins; delete and re-record doesn't add a year
select t.member('20000000-0000-0000-0000-00000000000a', 'a@example.org', '2026-03-01', null);
select t.ada();
insert into t.ids values ('a_old', t.rec('20000000-0000-0000-0000-00000000000a', 2500, '2026-06-01', 'cash', '40000000-0000-0000-0000-000000000001', null));
insert into t.ids values ('a_new', t.rec('20000000-0000-0000-0000-00000000000a', 5000, '2026-11-01', 'cash', '40000000-0000-0000-0000-000000000003', null));
reset role;
select t.ok('A: Gold, through 2027-11-01', t.tier('20000000-0000-0000-0000-00000000000a') = 'Gold T' and t.ends('20000000-0000-0000-0000-00000000000a') = '2027-11-01');
select t.ada();
select public.delete_payment(t.id('a_old'));
select t.rec('20000000-0000-0000-0000-00000000000a', 2500, '2026-06-01', 'cash', '40000000-0000-0000-0000-000000000001', null);
reset role;
select t.ok('A: delete the old one and record it again: still Gold through 2027-11-01', t.tier('20000000-0000-0000-0000-00000000000a') = 'Gold T'
  and t.ends('20000000-0000-0000-0000-00000000000a') = '2027-11-01');
select t.is('A', '20000000-0000-0000-0000-00000000000a', '2027-11-01', '2027-03-01', 'Gold T', null, true);

select t.member('20000000-0000-0000-0000-0000000000a2', 'a2@example.org', '2026-03-01', null);
select t.ada();
select t.rec('20000000-0000-0000-0000-0000000000a2', 5000, '2026-11-01', 'cash', '40000000-0000-0000-0000-000000000003', null);
select t.rec('20000000-0000-0000-0000-0000000000a2', 2500, '2025-11-01', 'cash', '40000000-0000-0000-0000-000000000001', 'last year''s, entered late');
reset role;
select t.ok('A2: an older payment entered late doesn''t change the tier (Gold) or add a year', t.tier('20000000-0000-0000-0000-0000000000a2') = 'Gold T'
  and t.ends('20000000-0000-0000-0000-0000000000a2') = '2027-11-01');
select t.is('A2', '20000000-0000-0000-0000-0000000000a2', '2027-11-01', '2027-03-01', 'Gold T', null, true);

-- ======================================================================== B (reviewer + tester): someone PayPal bills
select t.member('20000000-0000-0000-0000-00000000000b', 'b@example.org', '2026-03-01', '40000000-0000-0000-0000-000000000001');
insert into public.subscriptions (person_id, paypal_subscription_id, paypal_plan_id, status, tier_id, next_billing_at) values
  ('20000000-0000-0000-0000-00000000000b', 'I-B', 'P-1', 'active', '40000000-0000-0000-0000-000000000001', '2027-03-01 12:00-05');
select public.renew_membership('20000000-0000-0000-0000-00000000000b', '2027-03-01');
select t.is('B start', '20000000-0000-0000-0000-00000000000b', '2027-03-01', '2027-03-01', 'Bronze T', null, false);
select t.ada();
insert into t.ids values ('b1', t.rec('20000000-0000-0000-0000-00000000000b', 2500, '2026-12-01', 'cash', '40000000-0000-0000-0000-000000000003', 'meant for someone else'));
reset role;
select t.ok('B: PayPal billing them: the payment takes their tier (Bronze), not the one asked for', (select tier_id = '40000000-0000-0000-0000-000000000001' from public.payments where id = t.id('b1')));
select t.ok('B: their tier is untouched and no tier event', t.tier('20000000-0000-0000-0000-00000000000b') = 'Bronze T' and t.tier_events('20000000-0000-0000-0000-00000000000b') = 0);
select t.ok('B: through 2027-12-01 (the cash payment''s 12 months)', t.ends('20000000-0000-0000-0000-00000000000b') = '2027-12-01');
select t.is('B after cash', '20000000-0000-0000-0000-00000000000b', '2027-12-01', '2027-03-01', 'Bronze T', null, false);
update public.subscriptions set next_billing_at = '2028-03-01 12:00-05' where paypal_subscription_id = 'I-B';
select public.renew_membership('20000000-0000-0000-0000-00000000000b', '2028-03-01');
select t.is('B PayPal renews', '20000000-0000-0000-0000-00000000000b', '2028-03-01', '2028-03-01', 'Bronze T', null, false);
select t.ada();
select t.ok('B: delete the mistaken cash', public.delete_payment(t.id('b1')) = 'deleted');
reset role;
select t.ok('B: never below what PayPal was paid through (2028-03-01)', t.ends('20000000-0000-0000-0000-00000000000b') = '2028-03-01');
select t.is('B after delete', '20000000-0000-0000-0000-00000000000b', '2028-03-01', '2028-03-01', 'Bronze T', null, false);
select t.ada();
insert into t.ids values ('b2', t.rec('20000000-0000-0000-0000-00000000000b', 2500, '2026-12-01', 'cash', null, null));
select t.upd(t.id('b2'), '40000000-0000-0000-0000-000000000003', 2500, '2026-12-01', 'cash', null);
reset role;
select t.ok('B: an edit while PayPal bills them keeps the payment''s tier', (select tier_id = '40000000-0000-0000-0000-000000000001' from public.payments where id = t.id('b2'))
  and t.tier('20000000-0000-0000-0000-00000000000b') = 'Bronze T');
select t.is('B after edit', '20000000-0000-0000-0000-00000000000b', '2028-03-01', '2028-03-01', 'Bronze T', null, false);
update public.subscriptions set status = 'suspended' where paypal_subscription_id = 'I-B';
select t.ok('live: suspended still counts (PayPal holds it and can bill again)', public.has_live_subscription('20000000-0000-0000-0000-00000000000b'));
update public.subscriptions set status = 'active' where paypal_subscription_id = 'I-B';
select t.ada();
select public.delete_payment(t.id('b2'));
reset role;
select t.is('B renewals and manual changes in any order', '20000000-0000-0000-0000-00000000000b', '2028-03-01', '2028-03-01', 'Bronze T', null, false);

-- A checkout nobody finished doesn't count.
select t.member('20000000-0000-0000-0000-0000000000b9', 'pend@example.org', '2026-03-01', null);
insert into public.subscriptions (person_id, paypal_subscription_id, paypal_plan_id, status, tier_id, next_billing_at) values
  ('20000000-0000-0000-0000-0000000000b9', 'I-PEND', 'P-1', 'pending', '40000000-0000-0000-0000-000000000003', '2030-01-01 12:00-05');
select t.ok('live: pending doesn''t count', not public.has_live_subscription('20000000-0000-0000-0000-0000000000b9'));
select t.ada();
select t.rec('20000000-0000-0000-0000-0000000000b9', 2500, '2026-11-01', 'cash', '40000000-0000-0000-0000-000000000002', null);
reset role;
select t.ok('pending: the tier asked for is used and becomes theirs; the pending date is ignored', t.tier('20000000-0000-0000-0000-0000000000b9') = 'Silver T'
  and t.ends('20000000-0000-0000-0000-0000000000b9') = '2027-11-01');
select t.is('pending', '20000000-0000-0000-0000-0000000000b9', '2027-11-01', '2027-03-01', 'Silver T', null, true);

-- ======================================================================== C, D (reviewer): an old membership's payments don't touch a new one
select t.member('20000000-0000-0000-0000-00000000000c', 'c@example.org', '2026-03-01', null);
select t.ada();
insert into t.ids values ('c1', t.rec('20000000-0000-0000-0000-00000000000c', 5000, '2026-11-01', 'cash', '40000000-0000-0000-0000-000000000003', null));
reset role;
select public.end_membership('20000000-0000-0000-0000-00000000000c', 'admin');
insert into public.memberships (person_id, tier_id, join_emails) values ('20000000-0000-0000-0000-00000000000c', '40000000-0000-0000-0000-000000000002', false);
insert into public.subscriptions (person_id, paypal_subscription_id, paypal_plan_id, status, tier_id) values
  ('20000000-0000-0000-0000-00000000000c', 'I-C', 'P-2', 'active', '40000000-0000-0000-0000-000000000002');
select t.ada();
select t.ok('C: delete the old membership''s payment', public.delete_payment(t.id('c1')) = 'deleted');
reset role;
select t.ok('C: the new membership keeps PayPal''s tier (Silver)', t.tier('20000000-0000-0000-0000-00000000000c') = 'Silver T');
select t.is('C', '20000000-0000-0000-0000-00000000000c', t.d12(), t.d12(), 'Silver T', null, false);

select t.member('20000000-0000-0000-0000-00000000000d', 'd@example.org', '2026-03-01', null);
select t.ada();
insert into t.ids values ('d1', t.rec('20000000-0000-0000-0000-00000000000d', 2500, t.today(), 'cash', '40000000-0000-0000-0000-000000000003', null));
reset role;
select public.end_membership('20000000-0000-0000-0000-00000000000d', 'admin');
insert into public.memberships (person_id, join_emails, joined_at) values ('20000000-0000-0000-0000-00000000000d', false, now());
select t.ok('D: re-added: 12 months from today, no tier', t.ends('20000000-0000-0000-0000-00000000000d') = (t.today() + interval '12 months')::date
  and t.tier('20000000-0000-0000-0000-00000000000d') = '(none)');
select t.ada();
select t.upd(t.id('d1'), '40000000-0000-0000-0000-000000000001', 100, '2026-01-01', 'cheque', null);
reset role;
select t.ok('D: editing the old payment changes nothing on the new membership', t.ends('20000000-0000-0000-0000-00000000000d') = (t.today() + interval '12 months')::date
  and t.tier('20000000-0000-0000-0000-00000000000d') = '(none)');
select t.ada();
select public.delete_payment(t.id('d1'));
reset role;
select t.ok('D: deleting it changes nothing either', t.ends('20000000-0000-0000-0000-00000000000d') = (t.today() + interval '12 months')::date
  and t.tier('20000000-0000-0000-0000-00000000000d') = '(none)' and t.tier_events('20000000-0000-0000-0000-00000000000d') = 1);
select t.is('D', '20000000-0000-0000-0000-00000000000d', t.d12(), t.d12(), null, null, false);

-- ======================================================================== E (reviewer): the payment's tier deleted in between
select t.member('20000000-0000-0000-0000-00000000000e', 'e@example.org', '2026-03-01', '40000000-0000-0000-0000-000000000001');
select t.ada();
insert into t.ids values ('e1', t.rec('20000000-0000-0000-0000-00000000000e', 10000, '2026-11-01', 'cheque', '40000000-0000-0000-0000-000000000009', null));
reset role;
select t.ok('E: Patron', t.tier('20000000-0000-0000-0000-00000000000e') = 'Patron T');
update public.tiers set archived_at = now() where id = '40000000-0000-0000-0000-000000000009';
select t.ada();
select t.ok('E: their own deleted tier stays choosable while it''s theirs', t.upd(t.id('e1'), '40000000-0000-0000-0000-000000000009', 9000, '2026-11-01', 'cheque', null) = 'updated');
select public.delete_payment(t.id('e1'));
reset role;
select t.ok('E: deleted: back to Bronze, the tier from before', t.tier('20000000-0000-0000-0000-00000000000e') = 'Bronze T');
select t.is('E', '20000000-0000-0000-0000-00000000000e', '2027-03-01', '2027-03-01', 'Bronze T', null, false);
select t.ada();
select t.ok('E: recording with the deleted tier now that it isn''t theirs is refused', t.err($$select t.rec('20000000-0000-0000-0000-00000000000e', 10000, '2026-11-01', 'cheque', '40000000-0000-0000-0000-000000000009', null)$$) = '22023:tier');
reset role;

-- ======================================================================== F: record then Undo, edit then Undo leave everything as it was
select t.member('20000000-0000-0000-0000-00000000000f', 'f@example.org', '2026-03-01', '40000000-0000-0000-0000-000000000001');
select t.ada();
insert into t.ids values ('f0', t.rec('20000000-0000-0000-0000-00000000000f', 2500, '2026-09-01', 'cash', '40000000-0000-0000-0000-000000000002', null));
reset role;
create table t.snap as select ends_at, tier_id, tier_before_manual, tier_set_by_manual from public.memberships where person_id = '20000000-0000-0000-0000-00000000000f';
grant all on t.snap to public;
create function t.same_as_snap() returns boolean language sql security definer as $$
  select (select row(ends_at, tier_id, tier_before_manual, tier_set_by_manual) from public.memberships where person_id = '20000000-0000-0000-0000-00000000000f')
    is not distinct from (select row(ends_at, tier_id, tier_before_manual, tier_set_by_manual) from t.snap) $$;
grant execute on function t.same_as_snap() to public;
select t.ada();
insert into t.ids values ('f1', t.rec('20000000-0000-0000-0000-00000000000f', 5000, t.today(), 'cash', '40000000-0000-0000-0000-000000000003', null));
reset role;
select t.ok('F: record: Gold', t.tier('20000000-0000-0000-0000-00000000000f') = 'Gold T');
select t.ada();
select public.delete_payment(t.id('f1'));
reset role;
select t.ok('F: record then Undo: end date and tier exactly as before', t.same_as_snap());
select t.ada();
select t.upd(t.id('f0'), '40000000-0000-0000-0000-000000000003', 5000, t.today(), 'etransfer', 'x');
reset role;
select t.ok('F: edit: Gold, through 12 months from today', t.tier('20000000-0000-0000-0000-00000000000f') = 'Gold T' and t.ends('20000000-0000-0000-0000-00000000000f') = (t.today() + interval '12 months')::date);
select t.ada();
select t.upd(t.id('f0'), '40000000-0000-0000-0000-000000000002', 2500, '2026-09-01', 'cash', null);
reset role;
select t.ok('F: edit then Undo: exactly as before', t.same_as_snap());
select t.ada();
select t.upd(t.id('f0'), null, 2500, '2026-09-01', 'cash', null);
select t.upd(t.id('f0'), '40000000-0000-0000-0000-000000000002', 2500, '2026-09-01', 'cash', null);
reset role;
select t.ok('F: taking the only tier off and Undo: exactly as before', t.same_as_snap());
select t.ada();
select public.delete_payment(t.id('f0'));
reset role;
select t.ok('F: every payment deleted: 12 months from joining and the tier from before (Bronze)', t.ends('20000000-0000-0000-0000-00000000000f') = '2027-03-01'
  and t.tier('20000000-0000-0000-0000-00000000000f') = 'Bronze T');
select t.is('F', '20000000-0000-0000-0000-00000000000f', '2027-03-01', '2027-03-01', 'Bronze T', null, false);

-- ======================================================================== stale edits and two admins
select t.member('20000000-0000-0000-0000-000000000011', 's@example.org', '2026-03-01', null);
select t.ada();
insert into t.ids values ('s1', t.rec('20000000-0000-0000-0000-000000000011', 2500, '2026-11-01', 'cash', null, 'first'));
reset role;
select t.bea();
select t.ok('stale: Bea changes the amount', public.update_payment(t.id('s1'), null, 3000, '2026-11-01', 'cash', 'first', '{"amount_cents": 2500, "paid_on": "2026-11-01", "method": "cash", "tier_id": null, "note": "first"}') = 'updated');
reset role;
select t.ada();
select t.ok('stale: Ada saves the form she opened before: conflict', public.update_payment(t.id('s1'), '40000000-0000-0000-0000-000000000003', 2500, '2026-11-01', 'cash', 'mine',
  '{"amount_cents": 2500, "paid_on": "2026-11-01", "method": "cash", "tier_id": null, "note": "first"}') = 'conflict');
select t.ok('stale: a changed note is a conflict', public.update_payment(t.id('s1'), null, 3000, '2026-11-01', 'cash', null, '{"note": "something else"}') = 'conflict');
select t.ok('stale: a changed date is a conflict', public.update_payment(t.id('s1'), null, 3000, '2026-11-01', 'cash', null, '{"paid_on": "2026-10-01"}') = 'conflict');
select t.ok('stale: a changed method is a conflict', public.update_payment(t.id('s1'), null, 3000, '2026-11-01', 'cash', null, '{"method": "cheque"}') = 'conflict');
select t.ok('stale: a changed tier is a conflict', public.update_payment(t.id('s1'), null, 3000, '2026-11-01', 'cash', null, '{"tier_id": "40000000-0000-0000-0000-000000000003"}') = 'conflict');
reset role;
select t.ok('stale: nothing from the conflicts was saved', (select amount_cents = 3000 and tier_id is null and note = 'first' from public.payments where id = t.id('s1'))
  and t.tier('20000000-0000-0000-0000-000000000011') = '(none)');
select t.ada();
select t.ok('stale: with the current values it saves', public.update_payment(t.id('s1'), '40000000-0000-0000-0000-000000000003', 3000, '2026-11-01', 'cash', 'first',
  '{"amount_cents": 3000, "paid_on": "2026-11-01", "method": "cash", "tier_id": null, "note": " first "}') = 'updated');
reset role;
select t.ok('stale: saved, and Gold is theirs', t.tier('20000000-0000-0000-0000-000000000011') = 'Gold T');
select t.bea();
select t.ok('two admins: Bea deletes it', public.delete_payment(t.id('s1')) = 'deleted');
reset role;
select t.ada();
select t.ok('two admins: Ada''s edit of it is not_found', t.upd(t.id('s1'), null, 100, '2026-11-01', 'cash', null) = 'not_found');
select t.ok('two admins: Ada''s delete of it is not_found', public.delete_payment(t.id('s1')) = 'not_found');
reset role;
select t.ok('two admins: back to no tier and 12 months from joining', t.tier('20000000-0000-0000-0000-000000000011') = '(none)' and t.ends('20000000-0000-0000-0000-000000000011') = '2027-03-01');
select t.is('two admins', '20000000-0000-0000-0000-000000000011', '2027-03-01', '2027-03-01', null, null, false);

-- ======================================================================== update and delete: refusals
insert into public.payments (person_id, amount_cents, fee_cents, currency, paid_at, paypal_transaction_id, tier_id)
values ('20000000-0000-0000-0000-000000000001', 2500, 103, 'CAD', '2026-06-01', 'SALE-1', '40000000-0000-0000-0000-000000000001');
insert into public.payments (id, person_id, amount_cents, currency, paid_at, paypal_transaction_id) values
  ('30000000-0000-0000-0000-0000000000f1', null, 4000, 'CAD', now(), 'SALE-STRAY');
select t.ada();
select t.ok('update: an unknown payment', t.upd(gen_random_uuid(), null, 2500, '2026-11-01', 'cash', null) = 'not_found');
select t.ok('update: a PayPal payment', t.upd((select id from public.payments where paypal_transaction_id = 'SALE-1'), null, 1, '2026-11-01', 'cash', null) = 'not_manual');
select t.ok('update: an unlinked PayPal payment', t.upd('30000000-0000-0000-0000-0000000000f1', null, 1, '2026-11-01', 'cash', null) = 'not_manual');
select t.ok('delete: a PayPal payment', public.delete_payment((select id from public.payments where paypal_transaction_id = 'SALE-1')) = 'not_manual');
select t.ok('delete: an unlinked PayPal payment', public.delete_payment('30000000-0000-0000-0000-0000000000f1') = 'not_manual');
select t.ok('update: amount 0', t.upd(t.id('m1'), null, 0, '2026-11-20', 'cash', null) = 'invalid');
select t.ok('update: a negative amount', t.upd(t.id('m1'), null, -1, '2026-11-20', 'cash', null) = 'invalid');
select t.ok('update: online', t.upd(t.id('m1'), null, 2500, '2026-11-20', 'online', null) = 'invalid');
select t.ok('update: tomorrow', t.upd(t.id('m1'), null, 2500, t.today() + 1, 'cash', null) = 'invalid');
select t.ok('update: a null date', t.upd(t.id('m1'), null, 2500, null, 'cash', null) = 'invalid');
select t.ok('update: a long note', t.upd(t.id('m1'), null, 2500, '2026-11-20', 'cash', repeat('y', 2001)) = 'invalid');
select t.ok('update: an unknown tier', t.upd(t.id('m1'), gen_random_uuid(), 2500, '2026-11-20', 'cash', null) = 'invalid');
select t.ok('update: a deleted tier neither the payment''s nor theirs', t.upd(t.id('m1'), '40000000-0000-0000-0000-000000000004', 2500, '2026-11-20', 'cash', null) = 'invalid');
select t.ok('update: the same values again', t.upd(t.id('m1'), '40000000-0000-0000-0000-000000000002', 2500, '2026-11-20', 'etransfer', 'Paid at the AGM') = 'updated');
reset role;
select t.ok('update: refusals and a no-change save wrote nothing', (select amount_cents = 2500 and method = 'etransfer' from public.payments where id = t.id('m1'))
  and (select count(*) = 1 from public.payment_changes where payment_id = t.id('m1')));
select t.ok('PayPal rows untouched', (select count(*) = 2 and min(amount_cents) = 2500 from public.payments where method = 'online'));

-- ======================================================================== PayPal rows, the tier trigger, notifications
insert into public.subscriptions (id, person_id, paypal_subscription_id, paypal_plan_id, status, tier_id) values
  ('50000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'I-MEM', 'P-1', 'cancelled', '40000000-0000-0000-0000-000000000003');
insert into public.payments (person_id, subscription_id, amount_cents, currency, paid_at, paypal_transaction_id)
values ('20000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', 5000, 'CAD', now(), 'SALE-OLDHOOK');
select t.ok('trigger: a sale written without a tier takes its subscription''s', (select tier_id = '40000000-0000-0000-0000-000000000003' from public.payments where paypal_transaction_id = 'SALE-OLDHOOK'));
insert into public.payments (person_id, subscription_id, tier_id, amount_cents, currency, paid_at, paypal_transaction_id)
values ('20000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 5000, 'CAD', now(), 'SALE-NEWHOOK');
select t.ok('trigger: a tier that was sent is kept', (select tier_id = '40000000-0000-0000-0000-000000000001' from public.payments where paypal_transaction_id = 'SALE-NEWHOOK'));
insert into public.payments (person_id, subscription_id, amount_cents, currency, paid_at, paypal_transaction_id)
values ('20000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', 9999, 'CAD', now(), 'SALE-NEWHOOK')
on conflict (paypal_transaction_id) do nothing;
select t.ok('a repeated PayPal sale still adds and changes nothing', (select count(*) = 1 and min(amount_cents) = 5000 and min(tier_id::text) = '40000000-0000-0000-0000-000000000001'
  from public.payments where paypal_transaction_id = 'SALE-NEWHOOK'));
select t.ok('a PayPal row defaults to online, and still notifies paymentReceived', (select method = 'online' from public.payments where paypal_transaction_id = 'SALE-1')
  and (select count(*) = 3 from public.admin_notifications where type = 'paymentReceived'));
select t.ok('an online row must have a PayPal id', t.err($$insert into public.payments (amount_cents, currency, paid_at) values (100, 'CAD', now())$$) like '23514:%');
select t.ok('a manual row can''t have a PayPal id', t.err($$insert into public.payments (person_id, amount_cents, currency, paid_at, method, paypal_transaction_id) values ('20000000-0000-0000-0000-000000000001', 100, 'CAD', now(), 'cash', 'SALE-X')$$) like '23514:%');

-- ======================================================================== cancelled and deleted people
select t.member('20000000-0000-0000-0000-000000000012', 'gone@example.org', '2026-03-01', null);
select t.ada();
insert into t.ids values ('g1', t.rec('20000000-0000-0000-0000-000000000012', 2500, '2026-11-01', 'cash', null, null));
reset role;
select public.end_membership('20000000-0000-0000-0000-000000000012', 'admin');
select t.ada();
select t.ok('cancelled: their manual payment can be fixed', t.upd(t.id('g1'), '40000000-0000-0000-0000-000000000001', 2600, '2026-10-01', 'cash', null) = 'updated');
select t.ok('cancelled: and deleted', public.delete_payment(t.id('g1')) = 'deleted');
reset role;
select t.ok('cancelled: no membership was made by any of it', not exists (select 1 from public.memberships where person_id = '20000000-0000-0000-0000-000000000012'));

select t.member('20000000-0000-0000-0000-000000000013', 'del@example.org', '2026-03-01', null);
select t.ada();
insert into t.ids values ('del1', t.rec('20000000-0000-0000-0000-000000000013', 2500, '2026-11-01', 'cash', '40000000-0000-0000-0000-000000000002', 'Paid by her daughter Jane'));
select t.ok('delete_people: someone with only manual payments is deleted', public.delete_people(array['20000000-0000-0000-0000-000000000013']::uuid[]) = 1);
reset role;
select t.ok('delete_people: the payment stays with its amount and tier; its note goes', (select person_id = '20000000-0000-0000-0000-000000000013' and amount_cents = 2500
  and tier_id = '40000000-0000-0000-0000-000000000002' and note is null from public.payments where id = t.id('del1'))
  and not exists (select 1 from public.payment_changes where person_id = '20000000-0000-0000-0000-000000000013' and (after ->> 'note' is not null or before ->> 'note' is not null)));
select t.ada();
select t.ok('record: a deleted person is not a member', t.err($$select t.rec('20000000-0000-0000-0000-000000000013', 2500, '2026-11-01', 'cash', null, null)$$) = '22023:not_member');
select t.ok('G: a deleted person''s payment can be fixed', t.upd(t.id('del1'), null, 2000, '2026-11-01', 'cash', 'Paid by her daughter Jane, 12 Main St') = 'updated');
reset role;
select t.ok('G: but it gets no note', (select note is null and amount_cents = 2000 from public.payments where id = t.id('del1')));
select t.ada();
select t.ok('G: and it can be deleted', public.delete_payment(t.id('del1')) = 'deleted');
reset role;

-- ======================================================================== nothing else moved
select t.ok('every manual row is a positive CAD payment with fee 0 and no PayPal id', not exists (select 1 from public.payments where method <> 'online'
  and (kind <> 'payment' or amount_cents <= 0 or fee_cents <> 0 or currency <> 'CAD' or paypal_transaction_id is not null)));
select t.ok('no notification was ever written for a manual payment', (select count(*) = 4 from public.admin_notifications where type in ('paymentReceived', 'paymentUnmatched', 'refunds')));

-- ======================================================================== dates before 2000 are refused
select t.member('20000000-0000-0000-0000-000000000031', 'old2@example.org', '2026-03-01', null);
select t.ada();
select t.ok('date floor: 1999-12-31 is refused', t.err($$select t.rec('20000000-0000-0000-0000-000000000031', 100, '1999-12-31', 'cash', null, null)$$) = '22023:date');
select t.ok('date floor: 1899-01-01 is refused', t.err($$select t.rec('20000000-0000-0000-0000-000000000031', 100, '1899-01-01', 'cash', null, null)$$) = '22023:date');
insert into t.ids values ('floor', t.rec('20000000-0000-0000-0000-000000000031', 100, '2000-01-01', 'cash', null, null));
select t.ok('date floor: an edit to 1899-01-01 is invalid', t.upd(t.id('floor'), null, 100, '1899-01-01', 'cash', null) = 'invalid');
reset role;
select t.ok('date floor: 2000-01-01 is the earliest accepted, and the edit changed nothing', (select (paid_at at time zone 'America/Toronto')::date = '2000-01-01' from public.payments where id = t.id('floor')));

-- ======================================================================== R1 (reviewer): an end date an admin set is kept
select t.member('20000000-0000-0000-0000-000000000041', 'r1@example.org', t.today(), null);
select t.ada();
select public.set_membership_end('20000000-0000-0000-0000-000000000041', '2029-06-30');
reset role;
select t.is('R1 admin sets 2029-06-30', '20000000-0000-0000-0000-000000000041', '2029-06-30', '2029-06-30', null, null, false);
select t.ada();
insert into t.ids values ('r1', t.rec('20000000-0000-0000-0000-000000000041', 2500, t.today(), 'cash', null, null));
reset role;
select t.is('R1 a cash payment today keeps the admin''s 2029-06-30', '20000000-0000-0000-0000-000000000041', '2029-06-30', '2029-06-30', null, null, false);
select t.ada();
select public.set_membership_end('20000000-0000-0000-0000-000000000041', '2027-01-15');
reset role;
select t.is('R1 the admin moves it down to 2027-01-15: the payment still covers 12 months from today', '20000000-0000-0000-0000-000000000041', t.d12(), '2027-01-15', null, null, false);
select t.ada();
select t.upd(t.id('r1'), null, 2500, t.today(), 'cash', 'receipt 42');
reset role;
select t.is('R1 only a note added: nothing moves', '20000000-0000-0000-0000-000000000041', t.d12(), '2027-01-15', null, null, false);
select t.ada();
select public.delete_payment(t.id('r1'));
reset role;
select t.is('R1 payment deleted: the admin''s date', '20000000-0000-0000-0000-000000000041', '2027-01-15', '2027-01-15', null, null, false);
select t.ada();
select t.ok('set_membership_end: before they joined is still refused', t.err($$select public.set_membership_end('20000000-0000-0000-0000-000000000041', '2000-01-01')$$) = '22023');
select t.ok('set_membership_end: not a member is still refused', t.err($$select public.set_membership_end('20000000-0000-0000-0000-000000000003', '2030-01-01')$$) = '22023');
reset role;
select t.sign_in('00000000-0000-0000-0000-0000000000b1');
select t.ok('set_membership_end: still admins only', t.err($$select public.set_membership_end('20000000-0000-0000-0000-000000000041', '2030-01-01')$$) = '42501');
reset role;
select t.is('R1 the refused calls changed nothing', '20000000-0000-0000-0000-000000000041', '2027-01-15', '2027-01-15', null, null, false);

-- ======================================================================== R1b (reviewer): imported member renewed by an admin, mistaken cash deleted
select t.member('20000000-0000-0000-0000-000000000042', 'r1b@example.org', '2024-01-10', null);
select t.is('R1b imported in 2024: lapsed 2025-01-10', '20000000-0000-0000-0000-000000000042', '2025-01-10', '2025-01-10', null, null, false);
select t.ada();
select public.set_membership_end('20000000-0000-0000-0000-000000000042', '2027-01-10');
insert into t.ids values ('r1b', t.rec('20000000-0000-0000-0000-000000000042', 2500, '2026-01-05', 'cash', null, 'wrong person'));
reset role;
select t.is('R1b renewed by an admin to 2027-01-10; a payment of 2026-01-05 doesn''t move it', '20000000-0000-0000-0000-000000000042', '2027-01-10', '2027-01-10', null, null, false);
select t.ada();
select public.delete_payment(t.id('r1b'));
reset role;
select t.is('R1b the mistaken payment deleted: still 2027-01-10', '20000000-0000-0000-0000-000000000042', '2027-01-10', '2027-01-10', null, null, false);

-- ======================================================================== R2 (reviewer): added with a joined date in the future
insert into public.people (id, email, first_name, last_name) values ('20000000-0000-0000-0000-000000000043', 'r2@example.org', 'Test', 'Person');
insert into public.memberships (person_id, join_emails, joined_at) values ('20000000-0000-0000-0000-000000000043', false, (t.today() + 30) + time '12:00');
select t.ada();
select t.rec('20000000-0000-0000-0000-000000000043', 5000, t.today(), 'cash', '40000000-0000-0000-0000-000000000003', null);
reset role;
select t.is('R2 a payment recorded before a future joined date still counts: Gold; the later joined date wins', '20000000-0000-0000-0000-000000000043',
  (t.today() + 30 + interval '12 months')::date, (t.today() + 30 + interval '12 months')::date, 'Gold T', null, true);

-- ======================================================================== R4 (reviewer): renewed by PayPal with no billing date stored
select t.member('20000000-0000-0000-0000-000000000044', 'r4@example.org', '2026-03-01', '40000000-0000-0000-0000-000000000001');
insert into public.subscriptions (person_id, paypal_subscription_id, paypal_plan_id, status, tier_id, next_billing_at) values
  ('20000000-0000-0000-0000-000000000044', 'I-R4', 'P-1', 'active', '40000000-0000-0000-0000-000000000001', null);
select public.renew_membership('20000000-0000-0000-0000-000000000044', '2028-06-01');
select t.is('R4 renew_membership with no next_billing_at stored', '20000000-0000-0000-0000-000000000044', '2028-06-01', '2028-06-01', 'Bronze T', null, false);
select t.ada();
insert into t.ids values ('r4', t.rec('20000000-0000-0000-0000-000000000044', 2500, t.today(), 'cash', null, null));
reset role;
select t.is('R4 a cash payment keeps PayPal''s 2028-06-01', '20000000-0000-0000-0000-000000000044', '2028-06-01', '2028-06-01', 'Bronze T', null, false);
select public.renew_membership('20000000-0000-0000-0000-000000000044', '2027-01-01');
select t.is('R4 an older renewal date moves nothing back', '20000000-0000-0000-0000-000000000044', '2028-06-01', '2028-06-01', 'Bronze T', null, false);
select t.ada();
select public.delete_payment(t.id('r4'));
reset role;
select t.is('R4 deleted: 2028-06-01', '20000000-0000-0000-0000-000000000044', '2028-06-01', '2028-06-01', 'Bronze T', null, false);
select t.member('20000000-0000-0000-0000-000000000045', 'r4b@example.org', '2026-03-01', null);
select t.ada();
select t.rec('20000000-0000-0000-0000-000000000045', 2500, '2026-11-01', 'cash', null, null);
reset role;
select public.renew_membership('20000000-0000-0000-0000-000000000045', '2027-06-01');
select t.is('renew_membership below a manual payment''s term: the base still rises', '20000000-0000-0000-0000-000000000045', '2027-11-01', '2027-06-01', null, null, false);

-- ======================================================================== live: a cancelling subscription past its cancel date doesn't count
select t.member('20000000-0000-0000-0000-000000000046', 'cl@example.org', '2026-03-01', '40000000-0000-0000-0000-000000000001');
insert into public.subscriptions (person_id, paypal_subscription_id, paypal_plan_id, status, tier_id, next_billing_at, cancel_at) values
  ('20000000-0000-0000-0000-000000000046', 'I-CL', 'P-1', 'cancelling', '40000000-0000-0000-0000-000000000001', '2030-01-01 12:00-05', now() - interval '1 day');
select t.ok('live: cancelling past cancel_at doesn''t count', not public.has_live_subscription('20000000-0000-0000-0000-000000000046'));
select t.ada();
select t.rec('20000000-0000-0000-0000-000000000046', 2500, '2026-11-01', 'cash', '40000000-0000-0000-0000-000000000002', null);
reset role;
select t.is('cancelling past cancel_at: the tier asked for is used; its billing date is ignored', '20000000-0000-0000-0000-000000000046', '2027-11-01', '2027-03-01', 'Silver T', 'Bronze T', true);
update public.subscriptions set cancel_at = now() + interval '1 day' where paypal_subscription_id = 'I-CL';
select t.ok('live: cancelling before cancel_at counts', public.has_live_subscription('20000000-0000-0000-0000-000000000046'));
update public.subscriptions set cancel_at = null where paypal_subscription_id = 'I-CL';
select t.ok('live: cancelling with no cancel_at doesn''t count (as isPastCancelDate)', not public.has_live_subscription('20000000-0000-0000-0000-000000000046'));

-- ======================================================================== story A (tester): joined a year ago, pays by hand, then cancels
select t.member('20000000-0000-0000-0000-000000000051', 'sa@example.org', '2025-12-02', null);
select t.is('A0 added 2025-12-02', '20000000-0000-0000-0000-000000000051', '2026-12-02', '2026-12-02', null, null, false);
select t.ada();
select t.rec('20000000-0000-0000-0000-000000000051', 2500, '2025-12-10', 'cash', '40000000-0000-0000-0000-000000000002', 'paid at AGM, entered late');
reset role;
select t.is('A1 cash Silver dated 2025-12-10', '20000000-0000-0000-0000-000000000051', '2026-12-10', '2026-12-02', 'Silver T', null, true);
select t.ada();
select t.rec('20000000-0000-0000-0000-000000000051', 2500, '2026-11-25', 'cheque', '40000000-0000-0000-0000-000000000002', null);
insert into t.ids values ('sa3', t.rec('20000000-0000-0000-0000-000000000051', 2500, '2026-11-25', 'cheque', '40000000-0000-0000-0000-000000000002', null));
reset role;
select t.is('A2-A3 renewal cheque 2026-11-25, and a duplicate', '20000000-0000-0000-0000-000000000051', '2027-11-25', '2026-12-02', 'Silver T', null, true);
select t.ada();
select public.delete_payment(t.id('sa3'));
reset role;
select t.is('A4 duplicate deleted', '20000000-0000-0000-0000-000000000051', '2027-11-25', '2026-12-02', 'Silver T', null, true);
select t.ada();
select t.rec('20000000-0000-0000-0000-000000000051', 5000, t.today(), 'etransfer', '40000000-0000-0000-0000-000000000003', null);
reset role;
select t.is('A5 Gold e-transfer today', '20000000-0000-0000-0000-000000000051', greatest('2027-11-25'::date, t.d12()), '2026-12-02', 'Gold T', null, true);
select public.end_membership('20000000-0000-0000-0000-000000000051', 'admin');
select t.ok('A6 cancelled: no membership, the three payments stay', not exists (select 1 from public.memberships where person_id = '20000000-0000-0000-0000-000000000051')
  and (select count(*) = 3 from public.payments where person_id = '20000000-0000-0000-0000-000000000051'));

-- ======================================================================== story B (tester): joined through PayPal, a mistaken cash payment recorded and deleted
insert into public.people (id, email, first_name, last_name) values ('20000000-0000-0000-0000-000000000052', 'sb@example.org', 'Test', 'Person');
insert into public.memberships (person_id, tier_id, join_emails, joined_at) values ('20000000-0000-0000-0000-000000000052', '40000000-0000-0000-0000-000000000002', false, '2025-12-15 12:00-05');
insert into public.subscriptions (person_id, paypal_subscription_id, paypal_plan_id, status, tier_id, next_billing_at) values
  ('20000000-0000-0000-0000-000000000052', 'I-SB', 'P-2', 'active', '40000000-0000-0000-0000-000000000002', '2026-12-15 12:00-05');
select public.renew_membership('20000000-0000-0000-0000-000000000052', '2026-12-15');
select t.is('B0 PayPal, next bill 2026-12-15', '20000000-0000-0000-0000-000000000052', '2026-12-15', '2026-12-15', 'Silver T', null, false);
select t.ada();
insert into t.ids values ('sb1', t.rec('20000000-0000-0000-0000-000000000052', 2500, t.today(), 'cash', '40000000-0000-0000-0000-000000000003', null));
reset role;
select t.is('B1 mistaken cash today: 12 months from today, tier untouched', '20000000-0000-0000-0000-000000000052', greatest('2026-12-15'::date, t.d12()), '2026-12-15', 'Silver T', null, false);
select t.ok('B1 the payment took their tier, not Gold', (select tier_id = '40000000-0000-0000-0000-000000000002' from public.payments where id = t.id('sb1')));
select t.ada();
select public.delete_payment(t.id('sb1'));
reset role;
select t.is('B2 deleted: back to PayPal''s 2026-12-15', '20000000-0000-0000-0000-000000000052', '2026-12-15', '2026-12-15', 'Silver T', null, false);

-- ======================================================================== the new helpers and the replaced functions keep their privileges
select t.ok('privileges: the new helpers aren''t callable by the app', not has_function_privilege('authenticated', 'public.recompute_membership_end(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.recompute_membership_end(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.payment_in_current_membership(uuid, timestamptz)', 'execute'));
select t.ok('privileges: renew_membership is the server''s only', not has_function_privilege('authenticated', 'public.renew_membership(uuid, date)', 'execute')
  and not has_function_privilege('anon', 'public.renew_membership(uuid, date)', 'execute') and has_function_privilege('service_role', 'public.renew_membership(uuid, date)', 'execute'));
select t.ok('privileges: set_membership_end for signed-in users (admin check inside), not anon', has_function_privilege('authenticated', 'public.set_membership_end(uuid, date)', 'execute')
  and not has_function_privilege('anon', 'public.set_membership_end(uuid, date)', 'execute'));
select t.ok('every membership has an ends_at_base', not exists (select 1 from public.memberships where ends_at_base is null));

-- ======================================================================== lock order: record vs delete_people
-- delete_people locks the person, then deletes the membership. record_manual_payment takes the person first too, so
-- it waits there instead of holding the membership: the delete goes through and the record finds no member.
create extension dblink;
select t.member('20000000-0000-0000-0000-000000000021', 'lock@example.org', '2026-03-01', null);
select dblink_connect('other', format('host=127.0.0.1 port=%s dbname=%s user=postgres', current_setting('port'), current_database()));
select * from dblink('other', format('select set_config(%L, %L, false), set_config(%L, %L, false)',
  'request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', 'request.jwt.claims',
  jsonb_build_object('amr', jsonb_build_array(jsonb_build_object('method', 'otp', 'timestamp', extract(epoch from now())::bigint)))::text)) as x(a text, b text);
select dblink_exec('other', 'set role authenticated');
begin;
select 1 from public.people where id = '20000000-0000-0000-0000-000000000021' for update;
select dblink_send_query('other', $q$select public.record_manual_payment('20000000-0000-0000-0000-000000000021', 2500, '2026-11-01', 'cash', null, null)$q$);
select pg_sleep(0.5);
select t.ok('lock order: the record waits on the person row', dblink_is_busy('other') = 1);
set local lock_timeout = '3s';
delete from public.memberships where person_id = '20000000-0000-0000-0000-000000000021';
commit;
select t.ok('lock order: the membership delete went through without waiting on the record (no deadlock)',
  not exists (select 1 from public.memberships where person_id = '20000000-0000-0000-0000-000000000021'));
select * from dblink_get_result('other', false) as r(id uuid);
select t.ok('lock order: the record then finds no member', dblink_error_message('other') like '%not a member%');
select * from dblink_get_result('other', false) as r(id uuid);
select dblink_disconnect('other');
select t.ok('lock order: no payment was written', not exists (select 1 from public.payments where person_id = '20000000-0000-0000-0000-000000000021'));

-- ======================================================================== lock order: update and delete vs delete_people
-- delete_people locks the person, then (clearing payment notes) their payments. update_payment and delete_payment take
-- the person first too, so they wait there instead of holding the payment.
select t.member('20000000-0000-0000-0000-000000000022', 'lock2@example.org', '2026-03-01', null);
select t.ada();
insert into t.ids values ('lk1', t.rec('20000000-0000-0000-0000-000000000022', 2500, '2026-11-01', 'cash', null, 'a note'));
insert into t.ids values ('lk2', t.rec('20000000-0000-0000-0000-000000000022', 2600, '2026-11-02', 'cash', null, 'another'));
reset role;
select dblink_connect('other', format('host=127.0.0.1 port=%s dbname=%s user=postgres', current_setting('port'), current_database()));
select * from dblink('other', format('select set_config(%L, %L, false), set_config(%L, %L, false)',
  'request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', 'request.jwt.claims',
  jsonb_build_object('amr', jsonb_build_array(jsonb_build_object('method', 'otp', 'timestamp', extract(epoch from now())::bigint)))::text)) as x(a text, b text);
select dblink_exec('other', 'set role authenticated');
begin;
select 1 from public.people where id = '20000000-0000-0000-0000-000000000022' for update;
select dblink_send_query('other', format('select public.update_payment(%L, null, 3000, %L, %L, null, null)', t.id('lk1'), '2026-11-01', 'cash'));
select pg_sleep(0.5);
select t.ok('lock order: update_payment waits on the person row', dblink_is_busy('other') = 1);
set local lock_timeout = '3s';
update public.payments set note = null where person_id = '20000000-0000-0000-0000-000000000022' and note is not null;
commit;
select t.ok('lock order: the payments were updated without waiting on update_payment (no deadlock)', (select count(*) = 0 from public.payments where person_id = '20000000-0000-0000-0000-000000000022' and note is not null));
select t.ok('lock order: update_payment then saves', (select x from dblink_get_result('other') as r(x text)) = 'updated');
select * from dblink_get_result('other') as r(x text);
begin;
select 1 from public.people where id = '20000000-0000-0000-0000-000000000022' for update;
select dblink_send_query('other', format('select public.delete_payment(%L)', t.id('lk2')));
select pg_sleep(0.5);
select t.ok('lock order: delete_payment waits on the person row', dblink_is_busy('other') = 1);
set local lock_timeout = '3s';
update public.payments set note = 'x' where person_id = '20000000-0000-0000-0000-000000000022';
commit;
select t.ok('lock order: delete_payment then deletes', (select x from dblink_get_result('other') as r(x text)) = 'deleted');
select * from dblink_get_result('other') as r(x text);
select dblink_disconnect('other');
select t.ok('lock order: one payment left, at 3000', (select count(*) = 1 and min(amount_cents) = 3000 from public.payments where person_id = '20000000-0000-0000-0000-000000000022'));

do $$ begin raise notice 'ALL MANUAL PAYMENTS TESTS PASSED'; end $$;
