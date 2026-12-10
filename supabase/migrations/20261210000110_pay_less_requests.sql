-- "Pay less instead", after review (docs/backend/unsubscribe.md). A request now has a lifetime, a token of its own for
-- PayPal's return link, and a limit on how often one can be started; nothing records "confirmed" any more, so opening
-- a page never writes. Safe before the code that uses it deploys: only pay-less objects change.

drop function public.confirm_tier_change(text, text);
drop function public.request_tier_change(uuid, uuid, text);

alter table public.tier_change_requests
  drop column confirmed_at,
  add column id uuid not null default gen_random_uuid(),
  add column return_token uuid not null default gen_random_uuid() unique,
  add column expires_at timestamptz not null default now(),
  add column starts integer not null default 1,
  add column window_started_at timestamptz not null default now();

-- Null for no offer; otherwise the next tier down from what they pay now, until two days before the next charge.
create or replace function public.pay_less_offer(p_token uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  s public.subscriptions;
  v_plan public.tier_plans;
  v_current public.tiers;
  v_lower public.tiers;
begin
  select sub.* into s
  from public.people p
  join public.memberships m on m.person_id = p.id
  join public.subscriptions sub on sub.person_id = p.id
  where p.unsubscribe_token = p_token and p.deleted_at is null
    and sub.status = 'active' and not sub.gifts_membership
    and sub.tier_id is not null and sub.next_billing_at > now() + interval '2 days';
  if s.id is null then
    return null;
  end if;

  select * into v_plan from public.tier_plans
  where paypal_plan_id = s.paypal_plan_id and tier_id = s.tier_id and not includes_gift;
  if v_plan.paypal_plan_id is null then
    return null;
  end if;
  select * into v_current from public.tiers where id = s.tier_id;
  select * into v_lower from public.tiers
  where archived_at is null and price_cad < v_plan.price_cad
  order by price_cad desc, position, created_at, id
  limit 1;
  if v_lower.id is null then
    return null;
  end if;

  return jsonb_build_object(
    'subscription_id', s.id,
    'live', v_plan.live,
    'renews_at', s.next_billing_at,
    'current', jsonb_build_object('tier_id', v_current.id, 'name', v_current.name, 'price_cad', v_plan.price_cad),
    'lower', jsonb_build_object('tier_id', v_lower.id, 'name', v_lower.name, 'price_cad', v_lower.price_cad)
  );
end;
$$;

-- Saves what they asked for before PayPal is asked. Null when that tier and plan aren't what pay_less_offer offers;
-- {"limited": true} for a sixth start within an hour. Otherwise the PayPal subscription to revise, the request's id
-- (PayPal's idempotency key) and the token for PayPal's return link; both stay the same for the same change within the
-- hour, so repeated starts are one PayPal request. A request stops counting 14 days after the charge it was made for
-- (PayPal's retries end by then), and after 400 days whatever happens.
create function public.request_tier_change(p_token uuid, p_tier_id uuid, p_paypal_plan_id text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  o jsonb := public.pay_less_offer(p_token);
  v_subscription uuid := (o ->> 'subscription_id')::uuid;
  s public.subscriptions;
  r public.tier_change_requests;
  v_amount integer := (o #>> '{lower,price_cad}')::integer * 100;
  v_expires timestamptz;
  v_same boolean;
begin
  if o is null or p_tier_id is null or (o #>> '{lower,tier_id}')::uuid is distinct from p_tier_id then
    return null;
  end if;
  select * into s from public.subscriptions where id = v_subscription and status = 'active' for update;
  if s.id is null then
    return null;
  end if;
  if not exists (
    select 1 from public.tier_plans tp
    where tp.paypal_plan_id = p_paypal_plan_id and tp.tier_id = p_tier_id and not tp.includes_gift
      and tp.live = (o ->> 'live')::boolean and tp.price_cad = (o #>> '{lower,price_cad}')::integer
  ) then
    return null;
  end if;
  v_expires := least(s.next_billing_at + interval '14 days', now() + interval '400 days');

  select * into r from public.tier_change_requests where subscription_id = s.id for update;
  if r.subscription_id is not null and r.window_started_at > now() - interval '1 hour' then
    if r.starts >= 5 then
      return jsonb_build_object('limited', true);
    end if;
    v_same := r.tier_id = p_tier_id and r.paypal_plan_id = p_paypal_plan_id and r.amount_cents = v_amount and r.expires_at > now();
    update public.tier_change_requests
    set tier_id = p_tier_id, paypal_plan_id = p_paypal_plan_id, amount_cents = v_amount, requested_at = now(),
        expires_at = v_expires, starts = starts + 1,
        id = case when v_same then id else gen_random_uuid() end,
        return_token = case when v_same then return_token else gen_random_uuid() end
    where subscription_id = s.id
    returning * into r;
  else
    insert into public.tier_change_requests (subscription_id, tier_id, paypal_plan_id, amount_cents, expires_at)
    values (s.id, p_tier_id, p_paypal_plan_id, v_amount, v_expires)
    on conflict (subscription_id) do update
      set tier_id = excluded.tier_id, paypal_plan_id = excluded.paypal_plan_id, amount_cents = excluded.amount_cents,
          requested_at = now(), expires_at = excluded.expires_at, starts = 1, window_started_at = now(),
          id = gen_random_uuid(), return_token = gen_random_uuid()
    returning * into r;
  end if;
  return jsonb_build_object('paypal_subscription_id', s.paypal_subscription_id, 'request_id', r.id, 'return_token', r.return_token);
end;
$$;

-- What PayPal's return link shows, by the request's own token. Read only. `checkable`: worth asking PayPal which plan
-- the subscription is on (for a day after the request, while it and the subscription still count).
create function public.tier_change_return(p_return_token uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'paypal_subscription_id', s.paypal_subscription_id,
    'paypal_plan_id', r.paypal_plan_id,
    'tier_name', t.name,
    'amount_cents', r.amount_cents,
    'renews_at', s.next_billing_at,
    'checkable', s.status = 'active' and r.expires_at > now() and r.requested_at > now() - interval '1 day'
      and s.next_billing_at > now())
  from public.tier_change_requests r
  join public.subscriptions s on s.id = r.subscription_id
  join public.tiers t on t.id = r.tier_id
  where r.return_token = p_return_token
$$;

-- Changed: a request past its lifetime is ignored, and PayPal's tier replaces one a manual payment had set (someone
-- PayPal bills keeps PayPal's tier, 20261202001700), so nothing later puts the old tier back.
create or replace function public.apply_tier_change(p_subscription_id uuid, p_amount_cents integer, p_currency text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  s public.subscriptions;
  r public.tier_change_requests;
  m public.memberships;
  v_name text;
begin
  select * into s from public.subscriptions where id = p_subscription_id for update;
  if s.id is null or s.status = 'cancelled' or s.gifts_membership then
    return false;
  end if;
  select * into r from public.tier_change_requests where subscription_id = s.id for update;
  if r.subscription_id is null or r.expires_at <= now()
    or p_currency is distinct from 'CAD' or r.amount_cents is distinct from p_amount_cents then
    return false;
  end if;

  update public.subscriptions
  set tier_id = r.tier_id, paypal_plan_id = r.paypal_plan_id, expected_amount_cents = r.amount_cents, updated_at = now()
  where id = s.id;

  select * into m from public.memberships where person_id = s.person_id for update;
  if m.person_id is not null then
    update public.memberships
    set tier_id = r.tier_id, tier_before_manual = null, tier_set_by_manual = false,
        tier_chosen_at = case when m.tier_id is distinct from r.tier_id then now() else tier_chosen_at end
    where person_id = m.person_id;
    if m.tier_id is distinct from r.tier_id then
      select name into v_name from public.tiers where id = r.tier_id;
      insert into public.member_events (person_id, kind, at, tier_id, tier_name)
      values (m.person_id, 'tier_chosen', now(), r.tier_id, v_name);
    end if;
  end if;

  delete from public.tier_change_requests where subscription_id = s.id;
  return true;
end;
$$;

revoke execute on function public.request_tier_change(uuid, uuid, text) from public, anon, authenticated;
revoke execute on function public.tier_change_return(uuid) from public, anon, authenticated;
grant execute on function public.request_tier_change(uuid, uuid, text) to service_role;
grant execute on function public.tier_change_return(uuid) to service_role;
