-- Tests for 20261203000310_remove_member_keeps_history.sql: remove_member (the Undo of Add person) takes off a
-- membership nothing hangs on, and refuses when a payment, a PayPal subscription or a cancelled membership would be
-- left behind. Each check raises if it fails.

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@example.org'),
  ('00000000-0000-0000-0000-0000000000b1', 'mel@example.org');
insert into public.people (id, email, first_name, last_name, user_id) values
  ('10000000-0000-0000-0000-0000000000a1', 'admin@example.org', 'Ada', 'Admin', '00000000-0000-0000-0000-0000000000a1'),
  ('10000000-0000-0000-0000-0000000000b1', 'mel@example.org', 'Mel', 'Member', '00000000-0000-0000-0000-0000000000b1'),
  ('10000000-0000-0000-0000-0000000000c1', 'cal@example.org', 'Cal', 'Cancelled', null),
  ('10000000-0000-0000-0000-0000000000c2', 'pia@example.org', 'Pia', 'PayPal', null),
  ('10000000-0000-0000-0000-0000000000c3', 'gil@example.org', 'Gil', 'Gift', null),
  ('10000000-0000-0000-0000-0000000000c4', 'sub@example.org', 'Sue', 'Subscribed', null),
  ('10000000-0000-0000-0000-0000000000c5', 'ref@example.org', 'Rae', 'Refunded', null);
insert into public.admins (person_id) values ('10000000-0000-0000-0000-0000000000a1');
insert into public.memberships (person_id, join_emails) values ('10000000-0000-0000-0000-0000000000b1', false);
insert into public.tiers (id, name, price_cad, position) values ('40000000-0000-0000-0000-000000000001', 'Bronze T', 10, 91);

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
create function t.raises(p_sql text, p_state text) returns boolean language plpgsql as $$
begin
  execute p_sql;
  return false;
exception when others then
  return sqlstate = p_state;
end;
$$;
create function t.id(p_email text) returns uuid language sql security definer as $$ select id from public.people where email = p_email $$;
create function t.member(p_email text) returns boolean language sql security definer as $$
  select exists (select 1 from public.memberships m join public.people p on p.id = m.person_id where p.email = p_email) $$;
create function t.payments(p_email text) returns integer language sql security definer as $$
  select count(*)::integer from public.payments y join public.people p on p.id = y.person_id where p.email = p_email $$;
create function t.cancellations(p_email text) returns integer language sql security definer as $$
  select count(*)::integer from public.membership_cancellations c join public.people p on p.id = c.person_id where p.email = p_email $$;
grant execute on all functions in schema t to public;

-- ---------- who may call ----------
set role anon;
select t.ok('the public is refused', t.raises($$select public.remove_member('10000000-0000-0000-0000-0000000000b1')$$, '42501'));
reset role;
select t.sign_in('00000000-0000-0000-0000-0000000000b1');
select t.ok('a member is refused', t.raises($$select public.remove_member('10000000-0000-0000-0000-0000000000b1')$$, '42501'));
reset role;
select t.ok('anon can''t execute', not has_function_privilege('anon', 'public.remove_member(uuid)', 'execute'));
select t.ok('signed-in admins can', has_function_privilege('authenticated', 'public.remove_member(uuid)', 'execute'));
select t.ok('no grant to public', not exists (select 1 from pg_proc p, aclexplode(p.proacl) a
  where p.oid = 'public.remove_member(uuid)'::regprocedure and a.grantee = 0));
select t.ok('still a member', t.member('mel@example.org'));

-- ---------- an add with nothing on it is undone, as before ----------
select t.ada();
select t.ok('added', public.add_member('new@example.org', '', null, true, 'Nell', 'New') = 'added');
select public.add_note(t.id('new@example.org'), 'A note');
select public.remove_member(t.id('new@example.org'));
reset role;
select t.ok('the membership is off', not t.member('new@example.org'));
select t.ok('the person and their note stay', (select count(*) = 1 from public.people p join public.member_notes n on n.person_id = p.id
  where p.email = 'new@example.org' and p.deleted_at is null));
select t.ok('no cancellation is recorded for an undone add', t.cancellations('new@example.org') = 0);
select t.ada();
select public.remove_member(t.id('new@example.org'));
select public.remove_member('10000000-0000-0000-0000-00000000dead');
reset role;
select t.ok('again, or for nobody, does nothing', not t.member('new@example.org'));

-- ---------- a payment recorded since the add ----------
select t.ada();
select t.ok('added again', public.add_member('new@example.org', '', null, true, 'Nell', 'New') = 'added');
select public.record_manual_payment(t.id('new@example.org'), 5000, (now() at time zone 'America/Toronto')::date, 'cash', null, null);
select t.ok('refused once a manual payment is recorded', t.raises($$select public.remove_member(t.id('new@example.org'))$$, '22023'));
reset role;
select t.ok('still a member, with the payment', t.member('new@example.org') and t.payments('new@example.org') = 1);
select t.ada();
select t.ok('the payment deleted', public.delete_payment((select id from public.payments where person_id = t.id('new@example.org'))) = 'deleted');
select public.remove_member(t.id('new@example.org'));
reset role;
select t.ok('with the payment deleted the add can be undone', not t.member('new@example.org') and t.payments('new@example.org') = 0);

-- ---------- PayPal payments, a gifted membership's share, money back, a subscription ----------
insert into public.subscriptions (id, person_id, paypal_subscription_id, paypal_plan_id, status) values
  ('20000000-0000-0000-0000-0000000000c2', '10000000-0000-0000-0000-0000000000c2', 'I-PIA', 'P-1', 'cancelled'),
  ('20000000-0000-0000-0000-0000000000c4', '10000000-0000-0000-0000-0000000000c4', 'I-SUE', 'P-1', 'pending');
insert into public.payments (person_id, subscription_id, kind, amount_cents, currency, paid_at, paypal_transaction_id) values
  ('10000000-0000-0000-0000-0000000000c2', '20000000-0000-0000-0000-0000000000c2', 'payment', 2500, 'CAD', now() - interval '2 years', 'SALE-PIA'),
  ('10000000-0000-0000-0000-0000000000c3', null, 'gift', 2500, 'CAD', now() - interval '2 years', 'SALE-GIL'),
  ('10000000-0000-0000-0000-0000000000c5', null, 'refund', -2500, 'CAD', now() - interval '2 years', 'REF-RAE');
select t.ada();
select t.ok('people with old payments are added', (select bool_and(result = 'added') from public.add_members(
  '[{"email":"pia@example.org"},{"email":"gil@example.org"},{"email":"sub@example.org"},{"email":"ref@example.org"}]')));
select t.ok('refused: an old PayPal payment', t.raises($$select public.remove_member('10000000-0000-0000-0000-0000000000c2')$$, '22023'));
select t.ok('refused: a gifted membership''s share', t.raises($$select public.remove_member('10000000-0000-0000-0000-0000000000c3')$$, '22023'));
select t.ok('refused: money back', t.raises($$select public.remove_member('10000000-0000-0000-0000-0000000000c5')$$, '22023'));
select t.ok('refused: a PayPal subscription not yet cancelled', t.raises($$select public.remove_member('10000000-0000-0000-0000-0000000000c4')$$, '22023'));
reset role;
select t.ok('all four are still members', t.member('pia@example.org') and t.member('gil@example.org') and t.member('sub@example.org') and t.member('ref@example.org'));
select t.ok('and no payment moved', (select count(*) = 3 from public.payments where person_id is not null));
update public.subscriptions set status = 'cancelled' where id = '20000000-0000-0000-0000-0000000000c4';
select t.ada();
select public.remove_member('10000000-0000-0000-0000-0000000000c4');
reset role;
select t.ok('a cancelled subscription with no payment doesn''t hold the add', not t.member('sub@example.org'));

-- ---------- someone who had cancelled ----------
select t.ada();
select t.ok('added', public.add_member('cal@example.org', '', null, true, 'Cal', 'Cancelled') = 'added');
select t.ok('cancelled', public.cancel_memberships(array['10000000-0000-0000-0000-0000000000c1']::uuid[]) = 1);
select t.ok('refused: no membership, only the cancelled one on record', t.raises($$select public.remove_member('10000000-0000-0000-0000-0000000000c1')$$, '22023'));
select t.ok('added back', public.add_member('cal@example.org', '', null, true, 'Cal', 'Cancelled') = 'added');
select t.ok('refused: undoing the add would delete their cancellation', t.raises($$select public.remove_member('10000000-0000-0000-0000-0000000000c1')$$, '22023'));
reset role;
select t.ok('still a member, and the cancellation is still on record', t.member('cal@example.org') and t.cancellations('cal@example.org') = 1);

select 'ALL REMOVE MEMBER TESTS PASSED';
