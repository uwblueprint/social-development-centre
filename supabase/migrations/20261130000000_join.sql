-- Joining without signing in (docs/backend/join.md). The join page starts a yearly PayPal subscription on
-- the chosen tier. Nothing is written about the person until PayPal says the subscription is active:
-- paying is what makes a member, and it keeps a public form from adding people.

-- One PayPal plan per tier and price. A new price gets a new plan, so people already paying keep theirs.
-- Sandbox and live plans have different ids.
create table public.tier_plans (
  tier_id uuid not null references public.tiers (id),
  price_cad integer not null,
  live boolean not null,
  paypal_plan_id text not null unique,
  created_at timestamptz not null default now(),
  primary key (tier_id, price_cad, live)
);
alter table public.tier_plans enable row level security;

alter table public.subscriptions add column tier_id uuid references public.tiers (id);

-- Who is joining, kept beside their pending subscription until PayPal confirms it.
create table public.join_requests (
  subscription_id uuid primary key references public.subscriptions (id) on delete cascade,
  first_name text not null check (btrim(first_name) <> '' and length(first_name) <= 100),
  last_name text not null check (btrim(last_name) <> '' and length(last_name) <= 100),
  email text not null check (email = lower(btrim(email)) and length(email) <= 254),
  referral_id uuid references public.referrals (id) on delete set null,
  signup_link_id uuid references public.signup_links (id) on delete set null,
  visit_id uuid,
  created_at timestamptz not null default now()
);
create index join_requests_email on public.join_requests (email, created_at desc);
alter table public.join_requests enable row level security;

-- The referrer's first name for the join page's heading. Null for an unknown link.
create function public.join_referrer(p_referral_id uuid)
returns text
language sql stable security definer set search_path = ''
as $$
  select p.first_name from public.referrals r join public.people p on p.id = r.referrer_id where r.id = p_referral_id
$$;

-- Saves a join the moment PayPal has made its subscription. False when this address already pays, or
-- has started five joins in the last hour: the caller then cancels the subscription it just made.
create function public.begin_join(
  p_paypal_subscription_id text,
  p_paypal_plan_id text,
  p_tier_id uuid,
  p_first_name text,
  p_last_name text,
  p_email text,
  p_referral_id uuid default null,
  p_source text default null,
  p_visit_id uuid default null
)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_email text := lower(btrim(p_email));
  v_subscription uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('join ' || v_email, 0));
  if exists (
    select 1 from public.subscriptions s join public.people p on p.id = s.person_id
    where p.email = v_email and s.status in ('active', 'payment_problem', 'suspended')
  ) or (select count(*) from public.join_requests j where j.email = v_email and j.created_at > now() - interval '1 hour') >= 5 then
    return false;
  end if;

  insert into public.subscriptions (paypal_subscription_id, paypal_plan_id, tier_id)
  values (p_paypal_subscription_id, p_paypal_plan_id, p_tier_id)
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

-- PayPal says the subscription is active: they've paid. Called by the webhook and by the thank-you page,
-- whichever comes first; only the first call acts.
--   joined     now a member (or their existing membership now has this subscription and tier)
--   done       handled before
--   duplicate  they already pay on another subscription: the caller cancels this one in PayPal
--   unknown    not a subscription of ours
create function public.complete_join(p_paypal_subscription_id text, p_next_billing_at timestamptz default null)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  sub public.subscriptions;
  j public.join_requests;
  v_person uuid;
  v_tier_name text;
begin
  select * into sub from public.subscriptions where paypal_subscription_id = p_paypal_subscription_id for update;
  if sub.id is null then
    return 'unknown';
  end if;
  if sub.status <> 'pending' then
    return 'done';
  end if;

  select * into j from public.join_requests where subscription_id = sub.id;
  if j.subscription_id is not null then
    perform pg_advisory_xact_lock(hashtextextended('join ' || j.email, 0));
    insert into public.people (email, first_name, last_name) values (j.email, j.first_name, j.last_name)
    on conflict (email) do nothing;
    select id into v_person from public.people where email = j.email;

    if exists (
      select 1 from public.subscriptions s
      where s.person_id = v_person and s.id <> sub.id and s.status in ('pending', 'active', 'payment_problem', 'suspended', 'cancelling')
    ) then
      update public.subscriptions set status = 'cancelled', cancelled_at = now(), updated_at = now() where id = sub.id;
      return 'duplicate';
    end if;
  end if;

  update public.subscriptions
  set person_id = coalesce(v_person, person_id), status = 'active', next_billing_at = p_next_billing_at, updated_at = now()
  where id = sub.id;
  if v_person is null then
    return 'joined';
  end if;

  -- A payment can arrive before the subscription goes active; it was saved without a person.
  update public.payments set person_id = v_person where subscription_id = sub.id and person_id is null;

  select name into v_tier_name from public.tiers where id = sub.tier_id;
  insert into public.memberships (person_id, tier_id, tier_chosen_at) values (v_person, sub.tier_id, now())
  on conflict (person_id) do update set tier_id = excluded.tier_id, tier_chosen_at = excluded.tier_chosen_at;
  insert into public.member_events (person_id, kind, at, tier_id, tier_name)
  values (v_person, 'tier_chosen', now(), sub.tier_id, v_tier_name);
  perform public.apply_suppression(v_person);

  if j.signup_link_id is not null then
    insert into public.signup_link_events (link_id, kind, visit_id, person_id)
    values (j.signup_link_id, 'join', coalesce(j.visit_id, gen_random_uuid()), v_person)
    on conflict do nothing;
  end if;
  return 'joined';
end;
$$;

-- Same as before (referrals migration), except the referral link they joined through comes first: it
-- credits the referrer even when they join with a different address than the one they were referred at.
create or replace function public.membership_started()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  referral public.referrals;
begin
  if not exists (select 1 from public.referrals r3 where r3.referred_id = new.person_id) then
    update public.referrals r
    set referred_id = new.person_id, joined_at = new.joined_at
    where r.id = coalesce(
      (select j.referral_id from public.join_requests j
       join public.subscriptions s on s.id = j.subscription_id
       join public.referrals r2 on r2.id = j.referral_id
       where s.person_id = new.person_id and r2.referred_id is null and r2.referrer_id <> new.person_id
       order by j.created_at desc
       limit 1),
      (select s.referral_id from public.intake_submissions s
       join public.referrals r2 on r2.id = s.referral_id
       join public.people p on p.id = new.person_id
       where s.email = p.email and r2.referred_id is null and r2.referrer_id <> new.person_id
       order by s.created_at desc
       limit 1),
      (select r2.id from public.referrals r2
       join public.people p on p.email = r2.referred_email
       where p.id = new.person_id and r2.referred_id is null and r2.referrer_id <> new.person_id
       order by r2.created_at
       limit 1)
    )
    and r.referred_id is null
    returning r.* into referral;
  end if;

  if referral.id is not null then
    insert into public.member_events (person_id, kind, at, referral_id, join_emails)
    values (referral.referrer_id, 'referral_joined', new.joined_at, referral.id, new.join_emails);
  end if;

  insert into public.member_events (person_id, kind, at, referral_id, join_emails)
  values (new.person_id, 'joined', new.joined_at, referral.id, new.join_emails);
  return new;
end;
$$;

-- Joins are counted by complete_join, on the server, once someone has paid. The page can't claim one.
revoke execute on function public.record_signup_link_join(text, uuid) from public, anon, authenticated;

revoke execute on function public.join_referrer(uuid) from public;
grant execute on function public.join_referrer(uuid) to anon, authenticated;
revoke execute on function public.begin_join(text, text, uuid, text, text, text, uuid, text, uuid) from public, anon, authenticated;
revoke execute on function public.complete_join(text, timestamptz) from public, anon, authenticated;
grant execute on function public.begin_join(text, text, uuid, text, text, text, uuid, text, uuid) to service_role;
grant execute on function public.complete_join(text, timestamptz) to service_role;
