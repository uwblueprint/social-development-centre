-- Tests for 20261203000100_pay_less.sql and 20261203000110_pay_less_requests.sql. Each check raises if it fails.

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
  and (t.offer('gold@example.org') ->> 'subscription_id')::uuid = t.sub('I-GOLD'));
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
create function t.ask(p_email text, p_tier text, p_plan text) returns jsonb language sql as
  $$ select public.request_tier_change(t.token(p_email), t.tier(p_tier), p_plan) $$;
create function t.req(p_paypal text) returns public.tier_change_requests language sql as
  $$ select r from public.tier_change_requests r where r.subscription_id = t.sub(p_paypal) $$;
grant execute on all functions in schema t to public;

select t.ok('a tier that isn''t the offer is refused', t.ask('gold@example.org', 'Bronze', 'P-BRONZE') is null
  and t.ask('gold@example.org', 'Gold', 'P-GOLD') is null
  and public.request_tier_change(t.token('gold@example.org'), null, 'P-SILVER') is null);
select t.ok('another tier''s plan is refused', t.ask('gold@example.org', 'Silver', 'P-BRONZE') is null);
select t.ok('a gift plan is refused', t.ask('gold@example.org', 'Silver', 'P-SILVER-GIFT') is null);
select t.ok('a plan in the other PayPal environment is refused', t.ask('gold@example.org', 'Silver', 'P-SILVER-LIVE') is null);
select t.ok('an unknown plan is refused', t.ask('gold@example.org', 'Silver', 'P-NOPE') is null);
select t.ok('no offer, no request', t.ask('bronze@example.org', 'Bronze', 'P-BRONZE') is null
  and t.ask('cash@example.org', 'Silver', 'P-SILVER') is null
  and t.ask('gifter@example.org', 'Silver', 'P-SILVER') is null
  and t.ask('late@example.org', 'Silver', 'P-SILVER') is null
  and public.request_tier_change(gen_random_uuid(), t.tier('Silver'), 'P-SILVER') is null);
select t.ok('nothing saved by a refusal', not exists (select 1 from public.tier_change_requests));

update public.tiers set price_cad = 30 where name = 'Silver';
select t.ok('a plan at the tier''s old price is refused', t.ask('gold@example.org', 'Silver', 'P-SILVER') is null);
update public.tiers set price_cad = 25 where name = 'Silver';

create temp table first_ask as select t.ask('gold@example.org', 'Silver', 'P-SILVER') as j;
select t.ok('the offer is accepted: the PayPal subscription to change, an id and a return token',
  (select j ->> 'paypal_subscription_id' = 'I-GOLD' and (j ->> 'request_id')::uuid = (t.req('I-GOLD')).id
    and (j ->> 'return_token')::uuid = (t.req('I-GOLD')).return_token and j ->> 'limited' is null from first_ask));
select t.ok('the return token is not the person''s token or the request id',
  (t.req('I-GOLD')).return_token <> t.token('gold@example.org') and (t.req('I-GOLD')).return_token <> (t.req('I-GOLD')).id);
select t.ok('saved with a lifetime: 14 days past the charge it is for', (select r.tier_id = t.tier('Silver') and r.paypal_plan_id = 'P-SILVER'
  and r.amount_cents = 2500 and r.starts = 1 and r.expires_at = s.next_billing_at + interval '14 days'
  from public.tier_change_requests r join public.subscriptions s on s.id = r.subscription_id where s.paypal_subscription_id = 'I-GOLD'));
select t.ok('asking changes nothing else', (select tier_id = t.tier('Gold') and paypal_plan_id = 'P-GOLD' and status = 'active' and expected_amount_cents = 5000
  from public.subscriptions where paypal_subscription_id = 'I-GOLD')
  and (select tier_id = t.tier('Gold') and ends_at = date '2027-06-01' from public.memberships where person_id = t.person('gold@example.org')));
select t.ok('the offer stays: they can always try again', t.offer('gold@example.org') #>> '{lower,name}' = 'Silver');

-- ---------- repeated starts ----------
create temp table second_ask as select t.ask('gold@example.org', 'Silver', 'P-SILVER') as j;
select t.ok('the same change again within the hour is the same PayPal request and return link',
  (select a.j ->> 'request_id' = b.j ->> 'request_id' and a.j ->> 'return_token' = b.j ->> 'return_token' from first_ask a, second_ask b)
  and (select count(*) = 1 from public.tier_change_requests) and (t.req('I-GOLD')).starts = 2);
select t.ask('gold@example.org', 'Silver', 'P-SILVER') from generate_series(3, 5);
select t.ok('five starts in an hour', (t.req('I-GOLD')).starts = 5);
select t.ok('the sixth is refused', t.ask('gold@example.org', 'Silver', 'P-SILVER') = '{"limited": true}'::jsonb);
select t.ok('and changes nothing', (t.req('I-GOLD')).starts = 5
  and (select (t.req('I-GOLD')).id::text = j ->> 'request_id' from first_ask));
select t.ok('someone else is not limited by it', t.ask('away@example.org', 'Silver', 'P-SILVER') ->> 'paypal_subscription_id' = 'I-AWAY');
update public.tier_change_requests set window_started_at = now() - interval '61 minutes' where subscription_id = t.sub('I-GOLD');
create temp table later_ask as select t.ask('gold@example.org', 'Silver', 'P-SILVER') as j;
select t.ok('an hour later they can start again, as a new PayPal request with a new return link',
  (select a.j ->> 'request_id' <> b.j ->> 'request_id' and a.j ->> 'return_token' <> b.j ->> 'return_token' from first_ask a, later_ask b)
  and (t.req('I-GOLD')).starts = 1);
select t.ok('the old return link is dead', (select public.tier_change_return((j ->> 'return_token')::uuid) is null from first_ask));

update public.tiers set archived_at = now() where name = 'Silver';
create temp table other_ask as select t.ask('gold@example.org', 'Bronze', 'P-BRONZE') as j;
select t.ok('a different change within the hour is a different PayPal request',
  (select a.j ->> 'request_id' <> b.j ->> 'request_id' and a.j ->> 'return_token' <> b.j ->> 'return_token' from later_ask a, other_ask b)
  and (t.req('I-GOLD')).amount_cents = 1000 and (t.req('I-GOLD')).starts = 2);
update public.tiers set archived_at = null where name = 'Silver';
update public.tier_change_requests set window_started_at = now() - interval '2 hours' where subscription_id = t.sub('I-GOLD');
select t.ask('gold@example.org', 'Silver', 'P-SILVER');

-- ---------- PayPal's return link ----------
select t.ok('unknown return token', public.tier_change_return(gen_random_uuid()) is null and public.tier_change_return(null) is null
  and public.tier_change_return(t.token('gold@example.org')) is null);
select t.ok('the return link says what was asked for, and is worth checking with PayPal',
  (select j ->> 'paypal_subscription_id' = 'I-GOLD' and j ->> 'paypal_plan_id' = 'P-SILVER' and j ->> 'tier_name' = 'Silver'
    and (j ->> 'amount_cents')::int = 2500 and (j ->> 'checkable')::boolean
   from (select public.tier_change_return((t.req('I-GOLD')).return_token) as j) x));
create temp table before_read as select r::text as row from public.tier_change_requests r where subscription_id = t.sub('I-GOLD');
select public.tier_change_return((t.req('I-GOLD')).return_token), t.offer('gold@example.org');
select t.ok('reading writes nothing', (select b.row = (t.req('I-GOLD'))::text from before_read b));
update public.tier_change_requests set requested_at = now() - interval '25 hours' where subscription_id = t.sub('I-GOLD');
select t.ok('a day later the return link no longer asks PayPal',
  not (public.tier_change_return((t.req('I-GOLD')).return_token) ->> 'checkable')::boolean);
update public.tier_change_requests set requested_at = now() where subscription_id = t.sub('I-GOLD');

-- ---------- a sale before anything is approved, or for another amount ----------
select t.ok('the old amount changes nothing', not public.apply_tier_change(t.sub('I-GOLD'), 5000, 'CAD'));
select t.ok('another currency changes nothing', not public.apply_tier_change(t.sub('I-GOLD'), 2500, 'USD'));
select t.ok('no amount changes nothing', not public.apply_tier_change(t.sub('I-GOLD'), null, 'CAD'));
select t.ok('a subscription with no request changes nothing', not public.apply_tier_change(t.sub('I-SILVER'), 1000, 'CAD')
  and not public.apply_tier_change(gen_random_uuid(), 2500, 'CAD') and not public.apply_tier_change(null, 2500, 'CAD'));
select t.ok('still Gold, request kept', (select tier_id = t.tier('Gold') from public.memberships where person_id = t.person('gold@example.org'))
  and (t.req('I-GOLD')).subscription_id is not null);

-- ---------- an expired request ----------
update public.tier_change_requests set expires_at = now() - interval '1 minute' where subscription_id = t.sub('I-GOLD');
select t.ok('an expired request is ignored by a matching sale', not public.apply_tier_change(t.sub('I-GOLD'), 2500, 'CAD'));
select t.ok('and nothing moved', (select tier_id = t.tier('Gold') and paypal_plan_id = 'P-GOLD' from public.subscriptions where paypal_subscription_id = 'I-GOLD')
  and (select tier_id = t.tier('Gold') from public.memberships where person_id = t.person('gold@example.org')));
select t.ok('its return link no longer asks PayPal', not (public.tier_change_return((t.req('I-GOLD')).return_token) ->> 'checkable')::boolean);
select t.ok('the offer is still there', t.offer('gold@example.org') #>> '{lower,name}' = 'Silver');
update public.tier_change_requests set window_started_at = now() - interval '2 hours' where subscription_id = t.sub('I-GOLD');
create temp table expired_token as select (t.req('I-GOLD')).return_token as token;
select t.ok('asking again replaces it with a live one', t.ask('gold@example.org', 'Silver', 'P-SILVER') ->> 'paypal_subscription_id' = 'I-GOLD');
select t.ok('with a new return link and lifetime', (t.req('I-GOLD')).expires_at > now()
  and (select (t.req('I-GOLD')).return_token <> token from expired_token));

update public.subscriptions set next_billing_at = now() + interval '500 days' where paypal_subscription_id = 'I-AWAY';
update public.tier_change_requests set window_started_at = now() - interval '2 hours' where subscription_id = t.sub('I-AWAY');
select t.ask('away@example.org', 'Silver', 'P-SILVER');
select t.ok('never longer than 400 days', (t.req('I-AWAY')).expires_at <= now() + interval '400 days'
  and (t.req('I-AWAY')).expires_at > now() + interval '399 days');
update public.subscriptions set next_billing_at = now() + interval '20 days' where paypal_subscription_id = 'I-AWAY';

-- ---------- the renewal charges the lower amount ----------
update public.subscriptions set next_billing_at = now() - interval '3 days' where paypal_subscription_id = 'I-GOLD';
create temp table before_apply as select count(*) as events from public.member_events where person_id = t.person('gold@example.org');
select t.ok('the lower amount applies the change, also when PayPal charged a few days late', public.apply_tier_change(t.sub('I-GOLD'), 2500, 'CAD'));
select t.ok('subscription on the new tier, plan and amount', (select tier_id = t.tier('Silver') and paypal_plan_id = 'P-SILVER'
  and expected_amount_cents = 2500 and status = 'active' from public.subscriptions where paypal_subscription_id = 'I-GOLD'));
select t.ok('membership on the new tier, end date untouched', (select tier_id = t.tier('Silver') and ends_at = date '2027-06-01'
  and tier_chosen_at > now() - interval '1 minute' from public.memberships where person_id = t.person('gold@example.org')));
select t.ok('timeline shows the tier', (select count(*) = 1 from public.member_events
  where person_id = t.person('gold@example.org') and kind = 'tier_chosen' and tier_name = 'Silver'));
select t.ok('the request is done', (t.req('I-GOLD')).subscription_id is null);
select t.ok('the same sale again changes nothing', not public.apply_tier_change(t.sub('I-GOLD'), 2500, 'CAD'));
select t.ok('and adds nothing to the timeline', (select count(*) = b.events + 1 from public.member_events e, before_apply b
  where e.person_id = t.person('gold@example.org') group by b.events));
update public.subscriptions set next_billing_at = now() + interval '360 days' where paypal_subscription_id = 'I-GOLD';
select t.ok('next year they are offered the next tier down', t.offer('gold@example.org') #>> '{current,name}' = 'Silver'
  and t.offer('gold@example.org') #>> '{lower,name}' = 'Bronze');

-- ---------- approved in PayPal, never came back to the page; the tier since removed and renamed ----------
select t.ask('silver@example.org', 'Bronze', 'P-BRONZE');
update public.tiers set archived_at = now(), name = 'Bronze (old)' where name = 'Bronze';
select t.ok('the request still applies when the amount is charged', public.apply_tier_change(t.sub('I-SILVER'), 1000, 'CAD'));
select t.ok('on a tier since removed and renamed',
  (select tier_id = t.tier('Bronze (old)') from public.memberships where person_id = t.person('silver@example.org'))
  and (select expected_amount_cents = 1000 from public.subscriptions where paypal_subscription_id = 'I-SILVER')
  and exists (select 1 from public.member_events where person_id = t.person('silver@example.org') and tier_name = 'Bronze (old)'));
update public.tiers set archived_at = null, name = 'Bronze' where name = 'Bronze (old)';

-- ---------- asked, then cancelled ----------
select t.ask('quits@example.org', 'Silver', 'P-SILVER');
create temp table quits_token as select (t.req('I-QUITS')).return_token as token;
select public.end_paid_membership(t.sub('I-QUITS'), null, 'member');
select t.ok('cancelled: nothing to offer or apply, and the return link asks PayPal nothing', t.offer('quits@example.org') is null
  and not public.apply_tier_change(t.sub('I-QUITS'), 2500, 'CAD')
  and t.ask('quits@example.org', 'Silver', 'P-SILVER') is null
  and (select not (public.tier_change_return(token) ->> 'checkable')::boolean from quits_token));
select t.ok('and they are not a member again', not exists (select 1 from public.memberships where person_id = t.person('quits@example.org'))
  and (select tier_id = t.tier('Gold') and status = 'cancelled' from public.subscriptions where paypal_subscription_id = 'I-QUITS'));

-- ---------- a tier an admin's manual payment had set (20261202001700 to 001730) ----------
-- Before they paid by PayPal, a cash payment put them on Bronze (remembering Silver as the tier before it); joining
-- online then made them Gold. Someone PayPal bills keeps PayPal's tier, so the change replaces all of that.
update public.memberships set tier_before_manual = t.tier('Silver'), tier_set_by_manual = true where person_id = t.person('away@example.org');
select t.ok('applied', public.apply_tier_change(t.sub('I-AWAY'), 2500, 'CAD'));
select t.ok('PayPal''s tier, and no manual tier left to go back to', (select tier_id = t.tier('Silver') and tier_before_manual is null
  and not tier_set_by_manual from public.memberships where person_id = t.person('away@example.org')));
select public.recompute_membership(t.person('away@example.org'));
select t.ok('working the membership out again keeps PayPal''s tier', (select tier_id = t.tier('Silver') and ends_at = date '2027-06-01'
  from public.memberships where person_id = t.person('away@example.org')));
select t.ok('one timeline row for it', (select count(*) = 1 from public.member_events
  where person_id = t.person('away@example.org') and kind = 'tier_chosen' and tier_name = 'Silver'));

-- The membership is already on the tier (an admin's records moved it): applied, without a second timeline row.
update public.tier_change_requests set window_started_at = now() - interval '2 hours' where subscription_id = t.sub('I-AWAY');
select t.ask('away@example.org', 'Bronze', 'P-BRONZE');
update public.memberships set tier_id = t.tier('Bronze') where person_id = t.person('away@example.org');
create temp table before_away as select count(*) as events from public.member_events where person_id = t.person('away@example.org');
select t.ok('already on the tier: applied', public.apply_tier_change(t.sub('I-AWAY'), 1000, 'CAD'));
select t.ok('without a second timeline row',
  (select count(*) = b.events from public.member_events e, before_away b where e.person_id = t.person('away@example.org') group by b.events));

-- ---------- nobody ended, no date moved ----------
select t.ok('everyone who didn''t cancel is still a member with the same end date',
  (select count(*) = 9 and bool_and(ends_at = date '2027-06-01') from public.memberships));

-- ---------- a deleted subscription takes its request with it ----------
select t.ok('a request to delete', t.ask('gold@example.org', 'Bronze', 'P-BRONZE') ->> 'paypal_subscription_id' = 'I-GOLD');
create temp table gold_sub as select t.sub('I-GOLD') as id;
delete from public.subscriptions where paypal_subscription_id = 'I-GOLD';
select t.ok('request gone with its subscription', not exists (
  select 1 from public.tier_change_requests r join gold_sub g on g.id = r.subscription_id));

-- ---------- privileges ----------
select t.ok('the first version''s confirm function is gone', to_regprocedure('public.confirm_tier_change(text, text)') is null);
set role anon;
select t.ok('anon can''t read requests', t.refused('select 1 from public.tier_change_requests'));
select t.ok('anon can''t call any of it', t.refused('select public.pay_less_offer(gen_random_uuid())')
  and t.refused('select public.request_tier_change(gen_random_uuid(), gen_random_uuid(), ''P'')')
  and t.refused('select public.tier_change_return(gen_random_uuid())')
  and t.refused('select public.apply_tier_change(gen_random_uuid(), 1, ''CAD'')'));
reset role;
set role authenticated;
select t.ok('signed-in users can''t either', t.refused('select 1 from public.tier_change_requests')
  and t.refused('select public.pay_less_offer(gen_random_uuid())')
  and t.refused('select public.request_tier_change(gen_random_uuid(), gen_random_uuid(), ''P'')')
  and t.refused('select public.tier_change_return(gen_random_uuid())')
  and t.refused('select public.apply_tier_change(gen_random_uuid(), 1, ''CAD'')'));
reset role;
set role service_role;
select t.ok('the server can', public.pay_less_offer(gen_random_uuid()) is null and public.tier_change_return(gen_random_uuid()) is null
  and not public.apply_tier_change(gen_random_uuid(), 1, 'CAD'));
reset role;

do $$ begin raise notice 'ALL PAY LESS TESTS PASSED'; end $$;
