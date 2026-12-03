-- A membership ends by itself 30 days after its end date (docs/backend/member-directory.md, "Expiry").
-- The daily run calls expire_memberships(); nothing else does.

alter table public.membership_cancellations drop constraint membership_cancellations_source_check;
alter table public.membership_cancellations
  add constraint membership_cancellations_source_check check (source in ('member', 'admin', 'paypal', 'expired'));

-- Changed: an 'expired' ending writes no cancels notification, and its "Your membership is cancelled" email is
-- settled unsent.
create or replace function public.end_membership(p_person_id uuid, p_source text, p_reason text default null, p_by uuid default null)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  ended public.memberships;
  reason text := nullif(left(btrim(coalesce(p_reason, '')), 500), '');
begin
  delete from public.memberships where person_id = p_person_id returning * into ended;
  if ended.person_id is null then
    return false;
  end if;

  insert into public.membership_cancellations (person_id, joined_at, tier_id, cancelled_by, source, reason, email_settled_at)
  values (p_person_id, ended.joined_at, ended.tier_id, p_by, p_source, reason, case when p_source = 'expired' then now() end);
  insert into public.member_events (person_id, kind, at) values (p_person_id, 'cancelled', now());

  -- Admins already know about their own cancels. A notification must never stop the cancel itself.
  if p_source not in ('admin', 'expired') then
    begin
      perform public.notify_admins('cancels', 'cancels:' || p_person_id || ':' || ended.joined_at,
        jsonb_strip_nulls(jsonb_build_object('person', public.notification_person(p_person_id), 'reason', reason)));
    exception when others then
      raise warning 'cancel notification failed for person %: %', p_person_id, sqlerrm;
    end;
  end if;
  return true;
end;
$$;

-- Changed: an 'expired' ending starts no "a member cancels" automatic email.
create or replace function public.queue_cancellation_occurrences()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.source = 'expired' then
    return null;
  end if;
  perform public.queue_occurrences(
    array['cancelled'], null, new.person_id, 'cancelled:' || new.id, new.cancelled_at,
    jsonb_build_object('cancellation_id', new.id));
  return null;
end;
$$;

create function public.membership_expiry_due(p_ends_at date, p_now timestamptz default now())
returns boolean
language sql stable set search_path = ''
as $$
  select coalesce(p_ends_at + 30 < (p_now at time zone 'America/Toronto')::date, false)
$$;

-- Every subscription status but 'cancelled' keeps the membership: pending, active, payment_problem, suspended and
-- cancelling can all still be charged or come back. So does a join waiting on PayPal under their address.
create function public.membership_can_expire(p_person_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    join public.people p on p.id = m.person_id
    where m.person_id = p_person_id
      and p.deleted_at is null
      and public.membership_expiry_due(m.ends_at)
      and not exists (
        select 1 from public.subscriptions s where s.person_id = m.person_id and s.status <> 'cancelled')
      and not exists (
        select 1 from public.join_requests j join public.subscriptions s on s.id = j.subscription_id
        where j.email = lower(btrim(p.email)) and s.status <> 'cancelled')
  )
$$;

-- Someone whose row is locked (a payment being recorded, a renewal, a delete) is left for the next run. Under the
-- lock the end date is worked out again (it only ever moves later here) and the rules are checked again.
create function public.expire_memberships(p_limit integer default 200)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_cap integer := least(greatest(coalesce(p_limit, 200), 0), 200);
  v_person uuid;
  v_ends date;
  ended integer := 0;
begin
  for v_person in
    select m.person_id from public.memberships m
    where public.membership_expiry_due(m.ends_at) and public.membership_can_expire(m.person_id)
    order by m.person_id
    limit v_cap
  loop
    perform 1 from public.people where id = v_person for key share skip locked;
    continue when not found;
    select m.ends_at into v_ends from public.memberships m where m.person_id = v_person for update skip locked;
    continue when not found;
    perform public.recompute_membership_end(v_person);
    update public.memberships set ends_at = v_ends where person_id = v_person and ends_at < v_ends;
    continue when not public.membership_can_expire(v_person);
    if public.end_membership(v_person, 'expired') then
      ended := ended + 1;
    end if;
  end loop;
  return ended;
end;
$$;

revoke execute on function public.end_membership(uuid, text, text, uuid) from public, anon, authenticated;
revoke execute on function public.queue_cancellation_occurrences() from public, anon, authenticated;
revoke execute on function public.membership_expiry_due(date, timestamptz) from public, anon, authenticated;
revoke execute on function public.membership_can_expire(uuid) from public, anon, authenticated;
revoke execute on function public.expire_memberships(integer) from public, anon, authenticated;
grant execute on function public.expire_memberships(integer) to service_role;
