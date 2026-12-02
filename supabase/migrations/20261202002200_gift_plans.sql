-- Gifted memberships, part one: plans and joins (docs/backend/join.md, "Gifted memberships").
-- "Support gifted memberships" on /join charges twice the tier's price a year on a plan of its own: tier_plans.price_cad
-- stays the tier's price and includes_gift says the plan charges double. A join remembers whether it gifts and what
-- PayPal should charge, worked out here from the plan, never from the browser.
--
-- Safe before the code that uses it deploys: the deployed code still finds plans by (tier_id, price_cad, live), so the
-- primary key stays until supabase/after-deploy/20261202002290_gift_keys.sql, and begin_join's old arguments still work.

alter table public.tier_plans add column includes_gift boolean not null default false;
create unique index tier_plans_plan_key on public.tier_plans (tier_id, price_cad, live, includes_gift);

alter table public.subscriptions
  add column gifts_membership boolean not null default false,
  add column expected_amount_cents integer check (expected_amount_cents > 0),
  add constraint subscriptions_gift_amount check (not gifts_membership or (expected_amount_cents is not null and expected_amount_cents % 2 = 0));

-- True once the keys gifts need are in place: no unique key left on payments (paypal_transaction_id) alone, nor on
-- tier_plans (tier_id, price_cad, live). Until then nothing offers or saves a gift.
create function public.gifts_ready()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select not exists (
    select 1
    from pg_catalog.pg_index i
    where i.indisunique and i.indpred is null
      and i.indrelid in ('public.payments'::regclass, 'public.tier_plans'::regclass)
      and (select array_agg(a.attname::text order by a.attname)
           from unnest(i.indkey::int2[]) k join pg_catalog.pg_attribute a on a.attrelid = i.indrelid and a.attnum = k)
          in (array['paypal_transaction_id'], array['live', 'price_cad', 'tier_id'])
  )
$$;

-- Changed: p_gift. A gift needs a gift plan of the same tier; a plan's gift choice can't be changed by the caller.
-- expected_amount_cents is the plan's yearly charge (its price, doubled for a gift plan), null for a plan we don't know.
drop function public.begin_join(text, text, uuid, text, text, text, uuid, text, uuid);
create function public.begin_join(
  p_paypal_subscription_id text,
  p_paypal_plan_id text,
  p_tier_id uuid,
  p_first_name text,
  p_last_name text,
  p_email text,
  p_referral_id uuid default null,
  p_source text default null,
  p_visit_id uuid default null,
  p_gift boolean default false
)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_email text := lower(btrim(p_email));
  v_subscription uuid;
  v_gift boolean := coalesce(p_gift, false);
  v_plan public.tier_plans;
begin
  select * into v_plan from public.tier_plans where paypal_plan_id = p_paypal_plan_id;
  if v_gift and (v_plan.paypal_plan_id is null or not v_plan.includes_gift or v_plan.tier_id is distinct from p_tier_id) then
    raise exception 'A gift needs the tier''s gift plan' using errcode = '22023';
  end if;
  if v_gift and not public.gifts_ready() then
    raise exception 'Gifts aren''t ready' using errcode = '22023';
  end if;
  if not v_gift and v_plan.includes_gift then
    raise exception 'A gift plan needs a gift' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('join ' || v_email, 0));
  if exists (
    select 1 from public.subscriptions s join public.people p on p.id = s.person_id
    where p.email = v_email and s.status in ('active', 'payment_problem', 'suspended')
  ) or (select count(*) from public.join_requests j where j.email = v_email and j.created_at > now() - interval '1 hour') >= 5 then
    return false;
  end if;

  insert into public.subscriptions (paypal_subscription_id, paypal_plan_id, tier_id, gifts_membership, expected_amount_cents)
  values (p_paypal_subscription_id, p_paypal_plan_id, p_tier_id, v_gift,
    case when v_plan.paypal_plan_id is not null then v_plan.price_cad * 100 * (case when v_plan.includes_gift then 2 else 1 end) end)
  returning id into v_subscription;
  insert into public.join_requests (subscription_id, first_name, last_name, email, referral_id, signup_link_id, visit_id)
  values (
    v_subscription, btrim(p_first_name), btrim(p_last_name), v_email,
    (select r.id from public.referrals r where r.id = p_referral_id),
    (select l.id from public.signup_links l where l.slug = p_source),
    p_visit_id
  );
  return true;
end;
$$;

revoke execute on function public.gifts_ready() from public, anon, authenticated;
grant execute on function public.gifts_ready() to service_role;
revoke execute on function public.begin_join(text, text, uuid, text, text, text, uuid, text, uuid, boolean) from public, anon, authenticated;
grant execute on function public.begin_join(text, text, uuid, text, text, text, uuid, text, uuid, boolean) to service_role;
