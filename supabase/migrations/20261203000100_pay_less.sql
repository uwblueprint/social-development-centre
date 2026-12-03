-- "Pay less instead" on the cancel page (docs/backend/unsubscribe.md). tier_change_requests holds the lower tier a
-- member asked for; the tier only changes when PayPal first charges that amount (apply_tier_change).
-- Safe before the code that uses it deploys: one new table and four new functions, nothing existing is changed.

create table public.tier_change_requests (
  subscription_id uuid primary key references public.subscriptions (id) on delete cascade,
  tier_id uuid not null references public.tiers (id) on delete cascade,
  paypal_plan_id text not null,
  amount_cents integer not null check (amount_cents > 0),
  requested_at timestamptz not null default now(),
  confirmed_at timestamptz
);
alter table public.tier_change_requests enable row level security;

-- Null for no offer. `lower` is the next tier down from what they pay now, until two days before the next charge;
-- `switched` is a change PayPal has confirmed that hasn't been charged yet.
create function public.pay_less_offer(p_token uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  s public.subscriptions;
  v_plan public.tier_plans;
  v_current public.tiers;
  v_lower public.tiers;
  v_switched public.tiers;
  r public.tier_change_requests;
begin
  select sub.* into s
  from public.people p
  join public.memberships m on m.person_id = p.id
  join public.subscriptions sub on sub.person_id = p.id
  where p.unsubscribe_token = p_token and p.deleted_at is null
    and sub.status = 'active' and not sub.gifts_membership
    and sub.tier_id is not null and sub.next_billing_at > now();
  if s.id is null then
    return null;
  end if;

  select * into v_plan from public.tier_plans
  where paypal_plan_id = s.paypal_plan_id and tier_id = s.tier_id and not includes_gift;
  if v_plan.paypal_plan_id is null then
    return null;
  end if;
  select * into v_current from public.tiers where id = s.tier_id;

  select * into r from public.tier_change_requests where subscription_id = s.id;
  if r.confirmed_at is not null then
    select * into v_switched from public.tiers where id = r.tier_id;
  elsif s.next_billing_at > now() + interval '2 days' then
    select * into v_lower from public.tiers
    where archived_at is null and price_cad < v_plan.price_cad
    order by price_cad desc, position, created_at, id
    limit 1;
  end if;
  if v_switched.id is null and v_lower.id is null then
    return null;
  end if;

  return jsonb_build_object(
    'subscription_id', s.id,
    'paypal_subscription_id', s.paypal_subscription_id,
    'live', v_plan.live,
    'renews_at', s.next_billing_at,
    'current', jsonb_build_object('tier_id', v_current.id, 'name', v_current.name, 'price_cad', v_plan.price_cad),
    'lower', case when v_lower.id is null then null
      else jsonb_build_object('tier_id', v_lower.id, 'name', v_lower.name, 'price_cad', v_lower.price_cad) end,
    'switched', case when v_switched.id is null then null
      else jsonb_build_object('tier_id', v_switched.id, 'name', v_switched.name, 'amount_cents', r.amount_cents) end,
    'pending_plan_id', case when r.subscription_id is not null and r.confirmed_at is null then r.paypal_plan_id end
  );
end;
$$;

-- Returns the PayPal subscription to revise, or null when that tier and plan aren't what pay_less_offer offers.
create function public.request_tier_change(p_token uuid, p_tier_id uuid, p_paypal_plan_id text)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  o jsonb := public.pay_less_offer(p_token);
  v_subscription uuid := (o ->> 'subscription_id')::uuid;
begin
  if o is null or p_tier_id is null or (o #>> '{lower,tier_id}')::uuid is distinct from p_tier_id then
    return null;
  end if;
  perform 1 from public.subscriptions where id = v_subscription and status = 'active' for update;
  if not found then
    return null;
  end if;
  if not exists (
    select 1 from public.tier_plans tp
    where tp.paypal_plan_id = p_paypal_plan_id and tp.tier_id = p_tier_id and not tp.includes_gift
      and tp.live = (o ->> 'live')::boolean and tp.price_cad = (o #>> '{lower,price_cad}')::integer
  ) then
    return null;
  end if;

  insert into public.tier_change_requests (subscription_id, tier_id, paypal_plan_id, amount_cents)
  values (v_subscription, p_tier_id, p_paypal_plan_id, (o #>> '{lower,price_cad}')::integer * 100)
  on conflict (subscription_id) do update
    set tier_id = excluded.tier_id, paypal_plan_id = excluded.paypal_plan_id, amount_cents = excluded.amount_cents,
        requested_at = now()
    where public.tier_change_requests.confirmed_at is null;
  if not found then
    return null;
  end if;
  return o ->> 'paypal_subscription_id';
end;
$$;

create function public.confirm_tier_change(p_paypal_subscription_id text, p_paypal_plan_id text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  update public.tier_change_requests r
  set confirmed_at = coalesce(r.confirmed_at, now())
  from public.subscriptions s
  where s.id = r.subscription_id and s.paypal_subscription_id = p_paypal_subscription_id
    and s.status <> 'cancelled' and r.paypal_plan_id = p_paypal_plan_id;
  return found;
end;
$$;

-- A sale for exactly the amount they asked to pay moves the subscription and membership to that tier. Any other sale
-- changes nothing.
create function public.apply_tier_change(p_subscription_id uuid, p_amount_cents integer, p_currency text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  s public.subscriptions;
  r public.tier_change_requests;
  v_name text;
begin
  select * into s from public.subscriptions where id = p_subscription_id for update;
  if s.id is null or s.status = 'cancelled' or s.gifts_membership then
    return false;
  end if;
  select * into r from public.tier_change_requests where subscription_id = s.id for update;
  if r.subscription_id is null or p_currency is distinct from 'CAD' or r.amount_cents is distinct from p_amount_cents then
    return false;
  end if;

  update public.subscriptions
  set tier_id = r.tier_id, paypal_plan_id = r.paypal_plan_id, expected_amount_cents = r.amount_cents, updated_at = now()
  where id = s.id;

  update public.memberships set tier_id = r.tier_id, tier_chosen_at = now()
  where person_id = s.person_id and tier_id is distinct from r.tier_id;
  if found then
    select name into v_name from public.tiers where id = r.tier_id;
    insert into public.member_events (person_id, kind, at, tier_id, tier_name)
    values (s.person_id, 'tier_chosen', now(), r.tier_id, v_name);
  end if;

  delete from public.tier_change_requests where subscription_id = s.id;
  return true;
end;
$$;

revoke all on table public.tier_change_requests from public, anon, authenticated;
revoke execute on function public.pay_less_offer(uuid) from public, anon, authenticated;
revoke execute on function public.request_tier_change(uuid, uuid, text) from public, anon, authenticated;
revoke execute on function public.confirm_tier_change(text, text) from public, anon, authenticated;
revoke execute on function public.apply_tier_change(uuid, integer, text) from public, anon, authenticated;
grant execute on function public.pay_less_offer(uuid) to service_role;
grant execute on function public.request_tier_change(uuid, uuid, text) to service_role;
grant execute on function public.confirm_tier_change(text, text) to service_role;
grant execute on function public.apply_tier_change(uuid, integer, text) to service_role;
