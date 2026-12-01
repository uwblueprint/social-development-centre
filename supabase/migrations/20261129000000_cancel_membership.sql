-- Cancelling ends the membership at once (client, 27 Nov 2026; confirmed 29 Nov). Rejoining is a new
-- membership: a new join date and a new payment.
--
-- A memberships row still means "a member now", which every reader relies on. A cancelled membership
-- moves to membership_cancellations, so People can list who cancelled and the timeline shows it.

create table public.membership_cancellations (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.people (id) on delete cascade,
  joined_at timestamptz not null,
  tier_id uuid references public.tiers (id) on delete set null,
  cancelled_at timestamptz not null default now(),
  cancelled_by uuid references public.people (id) on delete set null,
  source text not null check (source in ('member', 'admin', 'paypal')),
  reason text check (char_length(reason) <= 500)
);
create index membership_cancellations_person on public.membership_cancellations (person_id, cancelled_at desc);

alter table public.membership_cancellations enable row level security;
create policy "Admins see cancellations" on public.membership_cancellations
  for select to authenticated using ((select public.is_admin()));

alter table public.member_events drop constraint member_events_kind_check;
alter table public.member_events
  add constraint member_events_kind_check
    check (kind in ('joined', 'referred_someone', 'referral_joined', 'tag_added', 'tier_chosen', 'cancelled'));

-- Ends a membership and records it. False when they weren't a member, so calling it twice is safe.
create function public.end_membership(p_person_id uuid, p_source text, p_reason text default null, p_by uuid default null)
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

  insert into public.membership_cancellations (person_id, joined_at, tier_id, cancelled_by, source, reason)
  values (p_person_id, ended.joined_at, ended.tier_id, p_by, p_source, reason);
  insert into public.member_events (person_id, kind, at) values (p_person_id, 'cancelled', now());

  -- Admins already know about their own cancels. A notification must never stop the cancel itself.
  if p_source <> 'admin' then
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

-- The subscription ends for good, and the membership with it. Called by our cancel and by PayPal's
-- webhook, so only the first call acts: a late or repeated event for an old subscription must not end a
-- membership they have since restarted.
drop function public.end_paid_membership(uuid, uuid);
create function public.end_paid_membership(
  p_subscription_id uuid,
  p_cancelled_by uuid default null,
  p_source text default 'paypal',
  p_reason text default null
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_person uuid;
begin
  update public.subscriptions
  set status = 'cancelled',
      cancelled_at = coalesce(cancelled_at, now()),
      cancelled_by = coalesce(cancelled_by, p_cancelled_by),
      updated_at = now()
  where id = p_subscription_id and status <> 'cancelled'
  returning person_id into v_person;

  if v_person is not null then
    perform public.end_membership(v_person, p_source, p_reason, p_cancelled_by);
  end if;
end;
$$;

-- Delete from People takes them off the list, cancelled or not.
create or replace function public.remove_member(p_person_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can remove members' using errcode = '42501';
  end if;

  delete from public.memberships where person_id = p_person_id;
  delete from public.membership_cancellations where person_id = p_person_id;
end;
$$;

-- An admin cancels memberships from People. Subscriptions are cancelled in PayPal first, by the app.
create function public.cancel_memberships(p_person_ids uuid[])
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
  cancelled integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if coalesce(cardinality(p_person_ids), 0) > 200 then
    raise exception 'At most 200 people at a time' using errcode = '22023';
  end if;
  foreach v_id in array coalesce(p_person_ids, '{}') loop
    if public.end_membership(v_id, 'admin', null, public.current_person_id()) then
      cancelled := cancelled + 1;
    end if;
  end loop;
  return cancelled;
end;
$$;

-- The member cancels from the link in their emails (no sign-in). The app cancels any PayPal subscription
-- first, then calls this with the secret key.
create function public.cancel_by_token(p_token uuid, p_reason text default null)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_person uuid;
begin
  select p.id into v_person from public.people p where p.unsubscribe_token = p_token;
  if v_person is null then
    return 'not_found';
  end if;
  return case when public.end_membership(v_person, 'member', p_reason) then 'cancelled' else 'not_member' end;
end;
$$;

revoke execute on function public.end_membership(uuid, text, text, uuid) from public, anon, authenticated;
revoke execute on function public.end_paid_membership(uuid, uuid, text, text) from public, anon, authenticated;
revoke execute on function public.cancel_memberships(uuid[]) from public, anon;
revoke execute on function public.cancel_by_token(uuid, text) from public, anon, authenticated;
grant execute on function public.end_paid_membership(uuid, uuid, text, text) to service_role;
grant execute on function public.cancel_memberships(uuid[]) to authenticated;
grant execute on function public.cancel_by_token(uuid, text) to service_role;
