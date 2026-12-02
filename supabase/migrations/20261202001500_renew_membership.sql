-- memberships.ends_at is the paid-through date: PayPal's next billing date (a Toronto date), moved by the
-- webhook on activation and every completed sale, and by complete_join for the first payment. Never moves back.
create function public.renew_membership(p_person_id uuid, p_ends_at date)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.memberships set ends_at = p_ends_at
  where person_id = p_person_id and ends_at < p_ends_at;
end;
$$;
revoke execute on function public.renew_membership(uuid, date) from public, anon, authenticated;
grant execute on function public.renew_membership(uuid, date) to service_role;

create or replace function public.complete_join(p_paypal_subscription_id text, p_next_billing_at timestamptz default null)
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
    if sub.person_id is not null then
      update public.payments set person_id = sub.person_id where subscription_id = sub.id and person_id is null;
    end if;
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
  if p_next_billing_at is not null then
    perform public.renew_membership(v_person, (p_next_billing_at at time zone 'America/Toronto')::date);
  end if;

  if j.signup_link_id is not null then
    insert into public.signup_link_events (link_id, kind, visit_id, person_id)
    values (j.signup_link_id, 'join', coalesce(j.visit_id, gen_random_uuid()), v_person)
    on conflict do nothing;
  end if;
  return 'joined';
end;
$$;
revoke execute on function public.complete_join(text, timestamptz) from public, anon, authenticated;
grant execute on function public.complete_join(text, timestamptz) to service_role;
