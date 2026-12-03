-- Tests for 20261203000100_pay_less.sql. Each check raises if it fails.

create schema t;
grant usage on schema t to public;
create function t.ok(p_name text, p_ok boolean) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAIL %', p_name; end if;
  raise notice 'ok  %', p_name;
end;
$$;
create function t.tier(p_name text) returns uuid language sql as $$ select id from public.tiers where name = p_name $$;
create function t.token(p_email text) returns uuid language sql as $$ select unsubscribe_token from public.people where email = p_email $$;
create function t.person(p_email text) returns uuid language sql as $$ select id from public.people where email = p_email $$;
create function t.sub(p_paypal text) returns uuid language sql as $$ select id from public.subscriptions where paypal_subscription_id = p_paypal $$;
create function t.offer(p_email text) returns jsonb language sql as $$ select public.pay_less_offer(t.token(p_email)) $$;
create function t.refused(p_sql text) returns boolean language plpgsql as $$
begin
  execute p_sql;
  return false;
exception when insufficient_privilege then
  return true;
end;
$$;
grant execute on all functions in schema t to public;

-- Gold 50, Silver 25 and Bronze 10 are seeded. Each has a sandbox plan; Gold and Silver also have gift and live plans,
-- which need the keys production has.
\ir ../after-deploy/20261202002290_gift_keys.sql
insert into public.tier_plans (tier_id, price_cad, live, paypal_plan_id, includes_gift) values
  (t.tier('Gold'), 50, false, 'P-GOLD', false),
  (t.tier('Silver'), 25, false, 'P-SILVER', false),
  (t.tier('Bronze'), 10, false, 'P-BRONZE', false),
  (t.tier('Gold'), 50, false, 'P-GOLD-GIFT', true),
  (t.tier('Silver'), 25, false, 'P-SILVER-GIFT', true),
  (t.tier('Silver'), 25, true, 'P-SILVER-LIVE', false);

insert into public.people (email, first_name, last_name) values
  ('gold@example.org', 'Gia', 'Gold'),
  ('silver@example.org', 'Sol', 'Silver'),
  ('bronze@example.org', 'Bo', 'Bronze'),
  ('cash@example.org', 'Cam', 'Cash'),
  ('gifter@example.org', 'Gil', 'Gifter'),
  ('legacy@example.org', 'Lee', 'Legacy'),
  ('late@example.org', 'Lou', 'Late'),
  ('failing@example.org', 'Fay', 'Failing'),
  ('quits@example.org', 'Quin', 'Quits'),
  ('away@example.org', 'Ava', 'Away');
insert into public.memberships (person_id, tier_id, join_emails, ends_at)
select p.id, t.tier(v.tier), false, date '2027-06-01'
from (values ('gold@example.org', 'Gold'), ('silver@example.org', 'Silver'), ('bronze@example.org', 'Bronze'),
  ('cash@example.org', 'Gold'), ('gifter@example.org', 'Gold'), ('legacy@example.org', 'Gold'), ('late@example.org', 'Gold'),
  ('failing@example.org', 'Gold'), ('quits@example.org', 'Gold'), ('away@example.org', 'Gold')) v (email, tier)
join public.people p on p.email = v.email;
insert into public.subscriptions (person_id, paypal_subscription_id, paypal_plan_id, tier_id, status, next_billing_at,
  gifts_membership, expected_amount_cents)
select t.person(v.email), v.paypal, v.plan, t.tier(v.tier), v.status, now() + v.renews, v.gift, v.expected
from (values
  ('gold@example.org', 'I-GOLD', 'P-GOLD', 'Gold', 'active', interval '20 days', false, 5000),
  ('silver@example.org', 'I-SILVER', 'P-SILVER', 'Silver', 'active', interval '20 days', false, null),
  ('bronze@example.org', 'I-BRONZE', 'P-BRONZE', 'Bronze', 'active', interval '20 days', false, 1000),
  ('gifter@example.org', 'I-GIFT', 'P-GOLD-GIFT', 'Gold', 'active', interval '20 days', true, 10000),
  ('legacy@example.org', 'I-LEGACY', 'P-ELSEWHERE', 'Gold', 'active', interval '20 days', false, null),
  ('late@example.org', 'I-LATE', 'P-GOLD', 'Gold', 'active', interval '1 day', false, 5000),
  ('failing@example.org', 'I-FAILING', 'P-GOLD', 'Gold', 'payment_problem', interval '20 days', false, 5000),
  ('quits@example.org', 'I-QUITS', 'P-GOLD', 'Gold', 'active', interval '20 days', false, 5000),
  ('away@example.org', 'I-AWAY', 'P-GOLD', 'Gold', 'active', interval '20 days', false, 5000)
) v (email, paypal, plan, tier, status, renews, gift, expected);

-- ---------- who is offered what ----------
select t.ok('Gold is offered Silver, the next tier down', t.offer('gold@example.org') #>> '{lower,name}' = 'Silver'
  and (t.offer('gold@example.org') #>> '{lower,price_cad}')::int = 25
  and t.offer('gold@example.org') #>> '{current,name}' = 'Gold'
  and (t.offer('gold@example.org') #>> '{current,price_cad}')::int = 50
  and t.offer('gold@example.org') ->> 'paypal_subscription_id' = 'I-GOLD'
  and t.offer('gold@example.org') ->> 'switched' is null
  and t.offer('gold@example.org') ->> 'pending_plan_id' is null);
select t.ok('Silver is offered Bronze', t.offer('silver@example.org') #>> '{lower,name}' = 'Bronze');
select t.ok('the lowest tier: no offer', t.offer('bronze@example.org') is null);
select t.ok('no PayPal subscription (cash): no offer', t.offer('cash@example.org') is null);
select t.ok('pays for a gifted membership too: no offer', t.offer('gifter@example.org') is null);
select t.ok('a plan we didn''t make: no offer', t.offer('legacy@example.org') is null);
select t.ok('renews within two days: no offer', t.offer('late@example.org') is null);
select t.ok('a failing payment: no offer', t.offer('failing@example.org') is null);
select t.ok('unknown token: no offer', public.pay_less_offer(gen_random_uuid()) is null and public.pay_less_offer(null) is null);

update public.subscriptions set next_billing_at = now() - interval '1 hour' where paypal_subscription_id = 'I-AWAY';
select t.ok('the charge date has passed: no offer', t.offer('away@example.org') is null);
update public.subscriptions set next_billing_at = null where paypal_subscription_id = 'I-AWAY';
select t.ok('no charge date: no offer', t.offer('away@example.org') is null);
update public.subscriptions set next_billing_at = now() + interval '20 days', status = 'pending' where paypal_subscription_id = 'I-AWAY';
select t.ok('not approved yet: no offer', t.offer('away@example.org') is null);
update public.subscriptions set status = 'active' where paypal_subscription_id = 'I-AWAY';
update public.people set deleted_at = now() where email = 'away@example.org';
select t.ok('a deleted person: no offer', t.offer('away@example.org') is null);
update public.people set deleted_at = null where email = 'away@example.org';
select t.ok('and offered again once none of that is true', t.offer('away@example.org') #>> '{lower,name}' = 'Silver');

-- ---------- tiers that changed since they joined ----------
update public.tiers set name = 'Supporter' where name = 'Silver';
select t.ok('a renamed tier shows its new name', t.offer('gold@example.org') #>> '{lower,name}' = 'Supporter');
update public.tiers set name = 'Silver' where name = 'Supporter';

update public.tiers set price_cad = 80 where name = 'Gold';
select t.ok('a new price for their tier: still compared with what they pay', (t.offer('gold@example.org') #>> '{current,price_cad}')::int = 50
  and t.offer('gold@example.org') #>> '{lower,name}' = 'Silver');
update public.tiers set price_cad = 50 where name = 'Gold';

update public.tiers set archived_at = now() where name = 'Silver';
select t.ok('a removed tier is skipped', t.offer('gold@example.org') #>> '{lower,name}' = 'Bronze');
update public.tiers set archived_at = now() where name = 'Bronze';
select t.ok('nothing cheaper left: no offer', t.offer('gold@example.org') is null);
update public.tiers set archived_at = null where name in ('Silver', 'Bronze');

insert into public.tiers (name, price_cad, position) values ('Twin', 25, 9);
select t.ok('two tiers at one price: the first in order', t.offer('gold@example.org') #>> '{lower,name}' = 'Silver');
update public.tiers set archived_at = now() where name = 'Twin';

update public.tiers set archived_at = now() where name = 'Gold';
select t.ok('their own tier removed: still offered the next one down', t.offer('gold@example.org') #>> '{lower,name}' = 'Silver'
  and t.offer('gold@example.org') #>> '{current,name}' = 'Gold');
update public.tiers set archived_at = null where name = 'Gold';

-- ---------- asking for the change ----------
select t.ok('a tier that isn''t the offer is refused',
  public.request_tier_change(t.token('gold@example.org'), t.tier('Bronze'), 'P-BRONZE') is null
  and public.request_tier_change(t.token('gold@example.org'), t.tier('Gold'), 'P-GOLD') is null
  and public.request_tier_change(t.token('gold@example.org'), null, 'P-SILVER') is null);
select t.ok('another tier''s plan is refused', public.request_tier_change(t.token('gold@example.org'), t.tier('Silver'), 'P-BRONZE') is null);
select t.ok('a gift plan is refused', public.request_tier_change(t.token('gold@example.org'), t.tier('Silver'), 'P-SILVER-GIFT') is null);
select t.ok('a plan in the other PayPal environment is refused',
  public.request_tier_change(t.token('gold@example.org'), t.tier('Silver'), 'P-SILVER-LIVE') is null);
select t.ok('an unknown plan is refused', public.request_tier_change(t.token('gold@example.org'), t.tier('Silver'), 'P-NOPE') is null);
select t.ok('no offer, no request', public.request_tier_change(t.token('bronze@example.org'), t.tier('Bronze'), 'P-BRONZE') is null
  and public.request_tier_change(t.token('cash@example.org'), t.tier('Silver'), 'P-SILVER') is null
  and public.request_tier_change(t.token('gifter@example.org'), t.tier('Silver'), 'P-SILVER') is null
  and public.request_tier_change(gen_random_uuid(), t.tier('Silver'), 'P-SILVER') is null);
select t.ok('nothing saved by a refusal', not exists (select 1 from public.tier_change_requests));

update public.tiers set price_cad = 30 where name = 'Silver';
select t.ok('a plan at the tier''s old price is refused',
  public.request_tier_change(t.token('gold@example.org'), t.tier('Silver'), 'P-SILVER') is null);
update public.tiers set price_cad = 25 where name = 'Silver';

select t.ok('the offer is accepted: the PayPal subscription to change',
  public.request_tier_change(t.token('gold@example.org'), t.tier('Silver'), 'P-SILVER') = 'I-GOLD');
select t.ok('saved, not confirmed', (select tier_id = t.tier('Silver') and paypal_plan_id = 'P-SILVER' and amount_cents = 2500 and confirmed_at is null
  from public.tier_change_requests where subscription_id = t.sub('I-GOLD')));
select t.ok('asking changes nothing else', (select tier_id = t.tier('Gold') and paypal_plan_id = 'P-GOLD' and status = 'active' and expected_amount_cents = 5000
  from public.subscriptions where paypal_subscription_id = 'I-GOLD')
  and (select tier_id = t.tier('Gold') and ends_at = date '2027-06-01' from public.memberships where person_id = t.person('gold@example.org')));
select t.ok('until PayPal confirms, the offer stays and the page knows to ask PayPal',
  t.offer('gold@example.org') #>> '{lower,name}' = 'Silver' and t.offer('gold@example.org') ->> 'pending_plan_id' = 'P-SILVER'
  and t.offer('gold@example.org') ->> 'switched' is null);
select t.ok('asking again is safe', public.request_tier_change(t.token('gold@example.org'), t.tier('Silver'), 'P-SILVER') = 'I-GOLD'
  and (select count(*) = 1 from public.tier_change_requests));

-- ---------- a sale before anything is approved, or for another amount ----------
select t.ok('the old amount changes nothing', not public.apply_tier_change(t.sub('I-GOLD'), 5000, 'CAD'));
select t.ok('another currency changes nothing', not public.apply_tier_change(t.sub('I-GOLD'), 2500, 'USD'));
select t.ok('no amount changes nothing', not public.apply_tier_change(t.sub('I-GOLD'), null, 'CAD'));
select t.ok('a subscription with no request changes nothing', not public.apply_tier_change(t.sub('I-SILVER'), 1000, 'CAD')
  and not public.apply_tier_change(gen_random_uuid(), 2500, 'CAD') and not public.apply_tier_change(null, 2500, 'CAD'));
select t.ok('still Gold, request kept', (select tier_id = t.tier('Gold') from public.memberships where person_id = t.person('gold@example.org'))
  and exists (select 1 from public.tier_change_requests where subscription_id = t.sub('I-GOLD')));

-- ---------- PayPal confirms ----------
select t.ok('another plan doesn''t confirm', not public.confirm_tier_change('I-GOLD', 'P-BRONZE'));
select t.ok('another subscription doesn''t confirm', not public.confirm_tier_change('I-SILVER', 'P-SILVER'));
select t.ok('the plan they asked for confirms', public.confirm_tier_change('I-GOLD', 'P-SILVER'));
create temp table first_confirm as select confirmed_at from public.tier_change_requests where subscription_id = t.sub('I-GOLD');
select t.ok('confirming again keeps the first time', public.confirm_tier_change('I-GOLD', 'P-SILVER')
  and (select r.confirmed_at = f.confirmed_at from public.tier_change_requests r, first_confirm f where r.subscription_id = t.sub('I-GOLD')));
select t.ok('the page shows the switch, and offers nothing more', t.offer('gold@example.org') #>> '{switched,name}' = 'Silver'
  and (t.offer('gold@example.org') #>> '{switched,amount_cents}')::int = 2500
  and t.offer('gold@example.org') ->> 'lower' is null and t.offer('gold@example.org') ->> 'pending_plan_id' is null);
select t.ok('a confirmed switch can''t be replaced', public.request_tier_change(t.token('gold@example.org'), t.tier('Silver'), 'P-SILVER') is null
  and public.request_tier_change(t.token('gold@example.org'), t.tier('Bronze'), 'P-BRONZE') is null);
select t.ok('confirming changes no tier or date', (select tier_id = t.tier('Gold') and ends_at = date '2027-06-01'
  from public.memberships where person_id = t.person('gold@example.org'))
  and (select tier_id = t.tier('Gold') and paypal_plan_id = 'P-GOLD' from public.subscriptions where paypal_subscription_id = 'I-GOLD'));
update public.subscriptions set next_billing_at = now() + interval '1 day' where paypal_subscription_id = 'I-GOLD';
select t.ok('the switch still shows in the last two days', t.offer('gold@example.org') #>> '{switched,name}' = 'Silver');

-- ---------- the renewal charges the lower amount ----------
create temp table before_apply as select count(*) as events from public.member_events where person_id = t.person('gold@example.org');
select t.ok('the lower amount applies the change', public.apply_tier_change(t.sub('I-GOLD'), 2500, 'CAD'));
select t.ok('subscription on the new tier, plan and amount', (select tier_id = t.tier('Silver') and paypal_plan_id = 'P-SILVER'
  and expected_amount_cents = 2500 and status = 'active' from public.subscriptions where paypal_subscription_id = 'I-GOLD'));
select t.ok('membership on the new tier, end date untouched', (select tier_id = t.tier('Silver') and ends_at = date '2027-06-01'
  and tier_chosen_at > now() - interval '1 minute' from public.memberships where person_id = t.person('gold@example.org')));
select t.ok('timeline shows the tier', (select count(*) = 1 from public.member_events
  where person_id = t.person('gold@example.org') and kind = 'tier_chosen' and tier_name = 'Silver'));
select t.ok('the request is done', not exists (select 1 from public.tier_change_requests where subscription_id = t.sub('I-GOLD')));
select t.ok('the same sale again changes nothing', not public.apply_tier_change(t.sub('I-GOLD'), 2500, 'CAD'));
select t.ok('and adds nothing to the timeline', (select count(*) = b.events + 1 from public.member_events e, before_apply b where e.person_id = t.person('gold@example.org') group by b.events));
select t.ok('a late confirmation changes nothing', not public.confirm_tier_change('I-GOLD', 'P-SILVER'));
update public.subscriptions set next_billing_at = now() + interval '360 days' where paypal_subscription_id = 'I-GOLD';
select t.ok('next year they are offered the next tier down', t.offer('gold@example.org') #>> '{current,name}' = 'Silver'
  and t.offer('gold@example.org') #>> '{lower,name}' = 'Bronze');

-- ---------- approved in PayPal, never came back to the page ----------
select public.request_tier_change(t.token('silver@example.org'), t.tier('Bronze'), 'P-BRONZE');
update public.tiers set archived_at = now(), name = 'Bronze (old)' where name = 'Bronze';
select t.ok('an unconfirmed request still applies when the amount is charged', public.apply_tier_change(t.sub('I-SILVER'), 1000, 'CAD'));
select t.ok('on a tier since removed and renamed',
  (select tier_id = t.tier('Bronze (old)') from public.memberships where person_id = t.person('silver@example.org'))
  and (select expected_amount_cents = 1000 from public.subscriptions where paypal_subscription_id = 'I-SILVER')
  and exists (select 1 from public.member_events where person_id = t.person('silver@example.org') and tier_name = 'Bronze (old)'));
update public.tiers set archived_at = null, name = 'Bronze' where name = 'Bronze (old)';

-- ---------- asked, then cancelled ----------
select public.request_tier_change(t.token('quits@example.org'), t.tier('Silver'), 'P-SILVER');
select public.end_paid_membership(t.sub('I-QUITS'), null, 'member');
select t.ok('cancelled: nothing to offer, confirm or apply', t.offer('quits@example.org') is null
  and not public.confirm_tier_change('I-QUITS', 'P-SILVER')
  and not public.apply_tier_change(t.sub('I-QUITS'), 2500, 'CAD')
  and public.request_tier_change(t.token('quits@example.org'), t.tier('Silver'), 'P-SILVER') is null);
select t.ok('and they are not a member again', not exists (select 1 from public.memberships where person_id = t.person('quits@example.org'))
  and (select tier_id = t.tier('Gold') and status = 'cancelled' from public.subscriptions where paypal_subscription_id = 'I-QUITS'));

-- ---------- a membership whose tier an admin's records already moved ----------
select public.request_tier_change(t.token('away@example.org'), t.tier('Silver'), 'P-SILVER');
update public.memberships set tier_id = t.tier('Silver') where person_id = t.person('away@example.org');
create temp table before_away as select count(*) as events from public.member_events where person_id = t.person('away@example.org');
select t.ok('already on the tier: applied', public.apply_tier_change(t.sub('I-AWAY'), 2500, 'CAD'));
select t.ok('without a second timeline row',
  (select count(*) = b.events from public.member_events e, before_away b where e.person_id = t.person('away@example.org') group by b.events));

-- ---------- nobody ended, no date moved ----------
select t.ok('everyone who didn''t cancel is still a member with the same end date',
  (select count(*) = 9 and bool_and(ends_at = date '2027-06-01') from public.memberships));

-- ---------- a deleted subscription takes its request with it ----------
select t.ok('a request to delete', public.request_tier_change(t.token('gold@example.org'), t.tier('Bronze'), 'P-BRONZE') = 'I-GOLD');
create temp table gold_sub as select t.sub('I-GOLD') as id;
delete from public.subscriptions where paypal_subscription_id = 'I-GOLD';
select t.ok('request gone with its subscription', not exists (
  select 1 from public.tier_change_requests r join gold_sub g on g.id = r.subscription_id));

-- ---------- privileges ----------
set role anon;
select t.ok('anon can''t read requests', t.refused('select 1 from public.tier_change_requests'));
select t.ok('anon can''t call any of it', t.refused('select public.pay_less_offer(gen_random_uuid())')
  and t.refused('select public.request_tier_change(gen_random_uuid(), gen_random_uuid(), ''P'')')
  and t.refused('select public.confirm_tier_change(''I'', ''P'')')
  and t.refused('select public.apply_tier_change(gen_random_uuid(), 1, ''CAD'')'));
reset role;
set role authenticated;
select t.ok('signed-in users can''t either', t.refused('select 1 from public.tier_change_requests')
  and t.refused('select public.pay_less_offer(gen_random_uuid())')
  and t.refused('select public.request_tier_change(gen_random_uuid(), gen_random_uuid(), ''P'')')
  and t.refused('select public.confirm_tier_change(''I'', ''P'')')
  and t.refused('select public.apply_tier_change(gen_random_uuid(), 1, ''CAD'')'));
reset role;
set role service_role;
select t.ok('the server can', public.pay_less_offer(gen_random_uuid()) is null and not public.apply_tier_change(gen_random_uuid(), 1, 'CAD'));
reset role;

do $$ begin raise notice 'ALL PAY LESS TESTS PASSED'; end $$;
