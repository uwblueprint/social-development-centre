-- Tests for 20261130000000_join.sql. Each check raises if it fails.

insert into public.people (id, email, first_name, last_name) values
  ('10000000-0000-0000-0000-0000000000a1', 'referrer@example.org', 'Rae', 'Referrer'),
  ('10000000-0000-0000-0000-0000000000a2', 'cash@example.org', 'Cam', 'Cash');
insert into public.memberships (person_id) values
  ('10000000-0000-0000-0000-0000000000a1'), ('10000000-0000-0000-0000-0000000000a2');
insert into public.referrals (id, referrer_id, referred_email, referred_first_name) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-0000000000a1', 'friend@work.example', 'Fay');
insert into public.signup_links (id, name, slug) values ('40000000-0000-0000-0000-000000000001', 'Fall fair', 'fall-fair');

create schema t;
create function t.ok(p_name text, p_ok boolean) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAIL %', p_name; end if;
  raise notice 'ok  %', p_name;
end;
$$;
create function t.tier(p_name text) returns uuid language sql as $$ select id from public.tiers where name = p_name $$;
create function t.person(p_email text) returns uuid language sql as $$ select id from public.people where email = p_email $$;
create function t.refused(p_sql text) returns boolean language plpgsql as $$
begin
  execute p_sql;
  return false;
exception when others then
  return sqlstate = '42501';
end;
$$;
grant usage on schema t to public;
grant execute on all functions in schema t to public;

-- ---------- starting: nothing about the person is written yet ----------
select t.ok('join saved', public.begin_join('I-1', 'P-GOLD', t.tier('Gold'), ' Fay ', 'Friend', ' Fay@Home.Example ',
  '30000000-0000-0000-0000-000000000001', 'fall-fair', '50000000-0000-0000-0000-000000000001'));
select t.ok('no person yet', t.person('fay@home.example') is null);
select t.ok('pending, with the tier', (select status = 'pending' and person_id is null and tier_id = t.tier('Gold')
  from public.subscriptions where paypal_subscription_id = 'I-1'));
select t.ok('unknown referral and link are dropped', public.begin_join('I-2', 'P-GOLD', t.tier('Gold'), 'Ned', 'New', 'ned@example.org',
  gen_random_uuid(), 'no-such-link'));

-- ---------- a payment that arrives before the subscription goes active ----------
insert into public.payments (subscription_id, amount_cents, currency, paid_at, paypal_transaction_id)
select id, 5000, 'CAD', now(), 'SALE-1' from public.subscriptions where paypal_subscription_id = 'I-1';

-- ---------- PayPal confirms: they become a member, once ----------
select t.ok('unknown subscription', public.complete_join('I-NOPE') = 'unknown');
select t.ok('joined', public.complete_join('I-1', now() + interval '1 year') = 'joined');
select t.ok('person made, name trimmed, email lowercased', (select first_name = 'Fay' and last_name = 'Friend'
  from public.people where email = 'fay@home.example'));
select t.ok('member on the tier', (select tier_id = t.tier('Gold') from public.memberships where person_id = t.person('fay@home.example')));
select t.ok('subscription active and theirs', (select status = 'active' and person_id = t.person('fay@home.example') and next_billing_at is not null
  from public.subscriptions where paypal_subscription_id = 'I-1'));
select t.ok('early payment linked', (select person_id = t.person('fay@home.example') from public.payments where paypal_transaction_id = 'SALE-1'));
select t.ok('referral credited through the link, at another address', (select referred_id = t.person('fay@home.example')
  from public.referrals where id = '30000000-0000-0000-0000-000000000001'));
select t.ok('referrer told', (select count(*) = 1 from public.member_events
  where person_id = '10000000-0000-0000-0000-0000000000a1' and kind = 'referral_joined'));
select t.ok('signup link join counted', (select count(*) = 1 from public.signup_link_events
  where link_id = '40000000-0000-0000-0000-000000000001' and kind = 'join' and person_id = t.person('fay@home.example')));
select t.ok('timeline: joined and tier chosen', (select count(*) = 2 from public.member_events
  where person_id = t.person('fay@home.example') and kind in ('joined', 'tier_chosen')));
select t.ok('a repeat does nothing', public.complete_join('I-1') = 'done'
  and (select count(*) = 1 from public.member_events where person_id = t.person('fay@home.example') and kind = 'joined'));

-- ---------- someone who already pays ----------
select t.ok('already paying: refused', not public.begin_join('I-3', 'P-GOLD', t.tier('Gold'), 'Fay', 'Friend', 'fay@home.example'));
select t.ok('and nothing saved', not exists (select 1 from public.subscriptions where paypal_subscription_id = 'I-3'));

-- Two joins started before either was paid: the second to go active is a duplicate.
select public.begin_join('I-4', 'P-SILVER', t.tier('Silver'), 'Ned', 'New', 'ned@example.org');
select t.ok('first one joins', public.complete_join('I-2') = 'joined');
select t.ok('second is a duplicate', public.complete_join('I-4') = 'duplicate');
select t.ok('duplicate is cancelled, tier unchanged', (select status = 'cancelled' from public.subscriptions where paypal_subscription_id = 'I-4')
  and (select tier_id = t.tier('Gold') from public.memberships where person_id = t.person('ned@example.org')));

-- ---------- a member who paid by cash starts paying online ----------
select public.begin_join('I-5', 'P-BRONZE', t.tier('Bronze'), 'Someone', 'Else', 'cash@example.org');
select t.ok('existing member joins', public.complete_join('I-5') = 'joined');
select t.ok('same person, name kept, tier set', (select p.first_name = 'Cam' and m.tier_id = t.tier('Bronze')
  from public.people p join public.memberships m on m.person_id = p.id where p.email = 'cash@example.org'));
select t.ok('not joined twice', (select count(*) = 1 from public.member_events
  where person_id = '10000000-0000-0000-0000-0000000000a2' and kind = 'joined'));

-- ---------- five starts an hour per address ----------
select public.begin_join('I-L' || n, 'P-GOLD', t.tier('Gold'), 'Lim', 'It', 'limit@example.org') from generate_series(1, 5) n;
select t.ok('sixth start refused', not public.begin_join('I-L6', 'P-GOLD', t.tier('Gold'), 'Lim', 'It', 'limit@example.org'));

-- ---------- the join page's heading ----------
select t.ok('referrer first name', public.join_referrer('30000000-0000-0000-0000-000000000001') = 'Rae');
select t.ok('unknown referral', public.join_referrer(gen_random_uuid()) is null);

-- ---------- a first payment saved without a person after the join was completed (20261202000200) ----------
-- PayPal's sale webhook read the subscription while it was pending, the thank-you page completed the join,
-- then the webhook wrote the payment with no person and called complete_join.
select public.begin_join('I-6', 'P-GOLD', t.tier('Gold'), 'Bea', 'Lin', 'bea@example.org');
select t.ok('thank-you page completes first', public.complete_join('I-6', '2027-12-02 15:00+00') = 'joined');
insert into public.payments (person_id, subscription_id, kind, amount_cents, currency, paid_at, paypal_transaction_id)
select null, id, 'payment', 5000, 'CAD', now(), 'TXN-6' from public.subscriptions where paypal_subscription_id = 'I-6';
select t.ok('the webhook''s call: handled before', public.complete_join('I-6', '2028-01-01 00:00+00') = 'done');
select t.ok('the late payment is linked to the member',
  (select person_id = t.person('bea@example.org') from public.payments where paypal_transaction_id = 'TXN-6'));
select t.ok('and nothing else is done again', (select status = 'active' and next_billing_at = '2027-12-02 15:00+00'
  from public.subscriptions where paypal_subscription_id = 'I-6')
  and (select count(*) = 1 from public.member_events where person_id = t.person('bea@example.org') and kind = 'joined')
  and (select count(*) = 1 from public.member_events where person_id = t.person('bea@example.org') and kind = 'tier_chosen'));
select t.ok('repeat: still handled before', public.complete_join('I-6') = 'done'
  and (select count(*) = 1 from public.payments where person_id = t.person('bea@example.org')));

-- The duplicate of two paid joins never got a person: its payment stays unlinked for an admin.
insert into public.payments (person_id, subscription_id, kind, amount_cents, currency, paid_at, paypal_transaction_id)
select null, id, 'payment', 2500, 'CAD', now(), 'TXN-4' from public.subscriptions where paypal_subscription_id = 'I-4';
select t.ok('duplicate: handled before', public.complete_join('I-4') = 'done');
select t.ok('duplicate''s payment stays unlinked', (select person_id is null from public.payments where paypal_transaction_id = 'TXN-4'));

-- ---------- a referrer with no first name on file is still credited ----------
insert into public.people (id, email) values ('10000000-0000-0000-0000-0000000000a3', 'noname@example.org');
insert into public.memberships (person_id) values ('10000000-0000-0000-0000-0000000000a3');
insert into public.referrals (id, referrer_id, referred_email) values
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-0000000000a3', 'pal@work.example');
select t.ok('no name for the heading', public.join_referrer('30000000-0000-0000-0000-000000000002') is null);
select public.begin_join('I-7', 'P-GOLD', t.tier('Gold'), 'Pal', 'Friend', 'pal@home.example', '30000000-0000-0000-0000-000000000002');
select t.ok('friend joins', public.complete_join('I-7') = 'joined');
select t.ok('referrer credited', (select referred_id = t.person('pal@home.example') from public.referrals
  where id = '30000000-0000-0000-0000-000000000002'));

-- ---------- who may call what ----------
set role anon;
select t.ok('anon: join_referrer allowed', public.join_referrer('30000000-0000-0000-0000-000000000001') = 'Rae');
select t.ok('anon: begin_join', t.refused($$select public.begin_join('I-X', 'P', gen_random_uuid(), 'a', 'b', 'c@d.e')$$));
select t.ok('anon: complete_join', t.refused($$select public.complete_join('I-1')$$));
reset role;
set role authenticated;
select t.ok('signed in: complete_join', t.refused($$select public.complete_join('I-1')$$));
reset role;
set role service_role;
select t.ok('server: complete_join allowed', public.complete_join('I-1') = 'done');
reset role;
set role anon;
select t.ok('anon: record_signup_link_join', t.refused($$select public.record_signup_link_join('fall-fair', gen_random_uuid())$$));
select t.ok('anon: cannot read join requests or plans', (select count(*) = 0 from public.join_requests)
  and (select count(*) = 0 from public.tier_plans));
reset role;

select 'ALL JOIN TESTS PASSED';
