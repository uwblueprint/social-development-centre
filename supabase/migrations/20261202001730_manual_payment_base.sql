-- Manual payments, take three (review, 2 Dec). The end date worked out after a manual change kept only what it could
-- derive, so an end date an admin set, or one PayPal renewed with no billing date stored, was lost. Now the end date
-- set by everything other than manual payments is kept beside it:
--
--   ends_at_base  set when the membership starts (12 months after joining unless given), by set_membership_end (an
--                 admin may move it either way), and raised by every PayPal renewal (renew_membership)
--   ends_at       the latest of ends_at_base, 12 months after each manual payment of this membership, and a live
--                 subscription's next billing date; worked out again after every manual change and admin end date
--
-- A manual payment belongs to the current membership when it was recorded after their last cancellation (rather than
-- after the joined date, which an admin can set in the future or the past).
-- A cancelling subscription stops counting as live once its cancel_at has passed (as isPastCancelDate does).
-- Payment dates can't be before 2000-01-01.
-- update_payment and delete_payment take the person before the payment, the order delete_people uses.

alter table public.memberships add column ends_at_base date;

update public.memberships m
set ends_at_base = case
  when exists (
    select 1 from public.payments p
    where p.person_id = m.person_id and p.method <> 'online' and p.kind = 'payment'
      and p.created_at > coalesce((select max(c.cancelled_at) from public.membership_cancellations c where c.person_id = m.person_id), '-infinity')
  ) then greatest(
    ((m.joined_at at time zone 'America/Toronto')::date + interval '12 months')::date,
    (select max((s.next_billing_at at time zone 'America/Toronto')::date) from public.subscriptions s
     where s.person_id = m.person_id and s.status in ('active', 'payment_problem', 'suspended') and s.next_billing_at is not null))
  else m.ends_at
end
where m.ends_at_base is null;

alter table public.memberships alter column ends_at_base set not null;

-- Changed: also sets ends_at_base (to the end date given, or the default).
create or replace function public.membership_ends_by_default()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.ends_at is null then
    new.ends_at := ((new.joined_at at time zone 'America/Toronto')::date + interval '12 months')::date;
  end if;
  if new.ends_at_base is null then
    new.ends_at_base := new.ends_at;
  end if;
  return new;
end;
$$;

create or replace function public.has_live_subscription(p_person_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.subscriptions s where s.person_id = p_person_id
    and (s.status in ('active', 'payment_problem', 'suspended') or (s.status = 'cancelling' and s.cancel_at > now())))
$$;

create function public.payment_in_current_membership(p_person_id uuid, p_created_at timestamptz)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select p_created_at > coalesce((select max(c.cancelled_at) from public.membership_cancellations c where c.person_id = p_person_id), '-infinity')
$$;

create function public.recompute_membership_end(p_person_id uuid)
returns void
language sql security definer set search_path = ''
as $$
  update public.memberships m
  set ends_at = greatest(
    m.ends_at_base,
    (select max(((p.paid_at at time zone 'America/Toronto')::date + interval '12 months')::date)
     from public.payments p
     where p.person_id = p_person_id and p.method <> 'online' and p.kind = 'payment'
       and public.payment_in_current_membership(p_person_id, p.created_at)),
    (select max((s.next_billing_at at time zone 'America/Toronto')::date)
     from public.subscriptions s
     where s.person_id = p_person_id and s.next_billing_at is not null
       and (s.status in ('active', 'payment_problem', 'suspended') or (s.status = 'cancelling' and s.cancel_at > now()))))
  where m.person_id = p_person_id
$$;

-- Changed: the end date comes from recompute_membership_end; payments of this membership are the ones recorded after
-- the last cancellation.
create or replace function public.recompute_membership(p_person_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  m public.memberships;
  v_newest uuid;
  v_target uuid;
  v_base uuid;
  v_flag boolean;
  v_name text;
begin
  select * into m from public.memberships where person_id = p_person_id for update;
  if m.person_id is null then
    return;
  end if;
  perform public.recompute_membership_end(p_person_id);

  v_target := m.tier_id;
  v_base := m.tier_before_manual;
  v_flag := m.tier_set_by_manual;
  if not public.has_live_subscription(p_person_id) then
    select p.tier_id into v_newest
    from public.payments p
    where p.person_id = p_person_id and p.method <> 'online' and p.kind = 'payment' and p.tier_id is not null
      and public.payment_in_current_membership(p_person_id, p.created_at)
    order by p.paid_at desc, p.created_at desc, p.id desc
    limit 1;
    if found then
      if not v_flag then
        v_base := m.tier_id;
        v_flag := true;
      end if;
      v_target := v_newest;
    elsif v_flag then
      v_target := v_base;
      v_base := null;
      v_flag := false;
    end if;
  end if;

  update public.memberships
  set tier_id = v_target,
      tier_before_manual = v_base,
      tier_set_by_manual = v_flag,
      tier_chosen_at = case when v_target is distinct from m.tier_id then now() else tier_chosen_at end
  where person_id = p_person_id;

  if v_target is distinct from m.tier_id and v_target is not null then
    select name into v_name from public.tiers where id = v_target;
    insert into public.member_events (person_id, kind, at, tier_id, tier_name) values (p_person_id, 'tier_chosen', now(), v_target, v_name);
  end if;
end;
$$;

-- Changed: also raises ends_at_base, even when ends_at doesn't move. Never moves either back.
create or replace function public.renew_membership(p_person_id uuid, p_ends_at date)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.memberships
  set ends_at_base = greatest(ends_at_base, p_ends_at),
      ends_at = greatest(ends_at, p_ends_at)
  where person_id = p_person_id and (ends_at < p_ends_at or ends_at_base < p_ends_at);
end;
$$;

-- Changed: the date becomes ends_at_base, and the end date is worked out again from it (manual payments and a live
-- subscription can still keep it later).
create or replace function public.set_membership_end(p_person_id uuid, p_ends_at date)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can change memberships' using errcode = '42501';
  end if;
  update public.memberships m set ends_at_base = p_ends_at
  where m.person_id = p_person_id
    and p_ends_at >= (m.joined_at at time zone 'America/Toronto')::date;
  if not found then
    raise exception 'Not a member, or the end date is before they joined' using errcode = '22023';
  end if;
  perform public.recompute_membership_end(p_person_id);
end;
$$;

-- Changed: a date before 2000-01-01 is refused (detail 'date').
create or replace function public.record_manual_payment(
  p_person_id uuid,
  p_amount_cents integer,
  p_paid_on date,
  p_method text,
  p_tier_id uuid,
  p_note text
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := public.current_person_id();
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  m public.memberships;
  t public.tiers;
  v_tier uuid := p_tier_id;
  v_payment public.payments;
  v_after public.memberships;
begin
  if not public.is_admin() then
    raise exception 'Only admins can record payments' using errcode = '42501';
  end if;
  if p_amount_cents is null or p_amount_cents <= 0 then
    raise exception 'The amount must be more than 0' using errcode = '22023', detail = 'amount';
  end if;
  if p_method is null or p_method not in ('cash', 'cheque', 'etransfer') then
    raise exception 'The method must be cash, cheque or e-transfer' using errcode = '22023', detail = 'method';
  end if;
  if p_paid_on is null or p_paid_on > public.toronto_today() or p_paid_on < date '2000-01-01' then
    raise exception 'The date must be between 2000-01-01 and today' using errcode = '22023', detail = 'date';
  end if;
  if length(v_note) > 2000 then
    raise exception 'The note is too long' using errcode = '22023', detail = 'note';
  end if;

  perform 1 from public.people where id = p_person_id for key share;
  select ms.* into m from public.memberships ms join public.people p on p.id = ms.person_id
  where ms.person_id = p_person_id and p.deleted_at is null
  for update of ms;
  if m.person_id is null then
    raise exception 'That person is not a member' using errcode = '22023', detail = 'not_member';
  end if;

  if public.has_live_subscription(p_person_id) then
    v_tier := m.tier_id;
  elsif v_tier is not null then
    select * into t from public.tiers where id = v_tier;
    if t.id is null or (t.archived_at is not null and m.tier_id is distinct from v_tier) then
      raise exception 'That tier can''t be chosen' using errcode = '22023', detail = 'tier';
    end if;
  end if;

  insert into public.payments (person_id, kind, amount_cents, fee_cents, currency, paid_at, method, note, tier_id, recorded_by)
  values (p_person_id, 'payment', p_amount_cents, 0, 'CAD', (p_paid_on + time '12:00') at time zone 'America/Toronto',
    p_method, v_note, v_tier, me)
  returning * into v_payment;

  perform public.recompute_membership(p_person_id);
  select * into v_after from public.memberships where person_id = p_person_id;

  insert into public.payment_changes (payment_id, person_id, action, by_person_id, after, ends_at_before, ends_at_after,
    tier_changed, tier_before, tier_after)
  values (v_payment.id, p_person_id, 'recorded', me, public.payment_snapshot(v_payment), m.ends_at, v_after.ends_at,
    v_after.tier_id is distinct from m.tier_id, m.tier_id, v_after.tier_id);
  return v_payment.id;
end;
$$;

-- Changed: the person is locked before the payment, and a date before 2000-01-01 is invalid.
create or replace function public.update_payment(
  p_payment_id uuid,
  p_tier_id uuid,
  p_amount_cents integer,
  p_paid_on date,
  p_method text,
  p_note text default null,
  p_was jsonb default null
)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := public.current_person_id();
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_tier uuid := p_tier_id;
  v_person uuid;
  v_old public.payments;
  v_new public.payments;
  m public.memberships;
  v_after public.memberships;
  t public.tiers;
begin
  if not public.is_admin() then
    raise exception 'Only admins can change payments' using errcode = '42501';
  end if;

  select person_id into v_person from public.payments where id = p_payment_id;
  perform 1 from public.people where id = v_person for key share;
  select * into v_old from public.payments where id = p_payment_id for update;
  if v_old.id is null then
    return 'not_found';
  end if;
  if v_old.method = 'online' or v_old.paypal_transaction_id is not null then
    return 'not_manual';
  end if;
  if v_old.person_id is distinct from v_person then
    return 'conflict';
  end if;
  if p_was is not null and (
    (p_was ? 'amount_cents' and (p_was ->> 'amount_cents')::integer is distinct from v_old.amount_cents)
    or (p_was ? 'paid_on' and (p_was ->> 'paid_on')::date is distinct from (v_old.paid_at at time zone 'America/Toronto')::date)
    or (p_was ? 'method' and p_was ->> 'method' is distinct from v_old.method)
    or (p_was ? 'tier_id' and (p_was ->> 'tier_id')::uuid is distinct from v_old.tier_id)
    or (p_was ? 'note' and nullif(btrim(coalesce(p_was ->> 'note', '')), '') is distinct from v_old.note)
  ) then
    return 'conflict';
  end if;

  select * into m from public.memberships where person_id = v_old.person_id for update;
  if exists (select 1 from public.people where id = v_old.person_id and deleted_at is not null) then
    v_note := null;
  end if;

  if p_amount_cents is null or p_amount_cents <= 0
    or p_method is null or p_method not in ('cash', 'cheque', 'etransfer')
    or p_paid_on is null or p_paid_on > public.toronto_today() or p_paid_on < date '2000-01-01'
    or length(v_note) > 2000 then
    return 'invalid';
  end if;
  if m.person_id is not null and public.has_live_subscription(m.person_id) then
    v_tier := v_old.tier_id;
  elsif v_tier is not null then
    select * into t from public.tiers where id = v_tier;
    if t.id is null or (t.archived_at is not null and v_old.tier_id is distinct from v_tier and m.tier_id is distinct from v_tier) then
      return 'invalid';
    end if;
  end if;

  update public.payments
  set tier_id = v_tier,
      amount_cents = p_amount_cents,
      paid_at = case when (v_old.paid_at at time zone 'America/Toronto')::date = p_paid_on then v_old.paid_at
                     else (p_paid_on + time '12:00') at time zone 'America/Toronto' end,
      method = p_method,
      note = v_note
  where id = v_old.id
  returning * into v_new;

  if public.payment_snapshot(v_new) = public.payment_snapshot(v_old) then
    return 'updated';
  end if;

  perform public.recompute_membership(v_old.person_id);
  select * into v_after from public.memberships where person_id = v_old.person_id;

  insert into public.payment_changes (payment_id, person_id, action, by_person_id, before, after, ends_at_before, ends_at_after,
    tier_changed, tier_before, tier_after)
  values (v_old.id, v_old.person_id, 'updated', me, public.payment_snapshot(v_old), public.payment_snapshot(v_new),
    m.ends_at, v_after.ends_at, v_after.tier_id is distinct from m.tier_id, m.tier_id, v_after.tier_id);
  return 'updated';
end;
$$;

-- Changed: the person is locked before the payment.
create or replace function public.delete_payment(p_payment_id uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := public.current_person_id();
  v_person uuid;
  v_old public.payments;
  m public.memberships;
  v_after public.memberships;
begin
  if not public.is_admin() then
    raise exception 'Only admins can delete payments' using errcode = '42501';
  end if;

  select person_id into v_person from public.payments where id = p_payment_id;
  perform 1 from public.people where id = v_person for key share;
  select * into v_old from public.payments where id = p_payment_id for update;
  if v_old.id is null then
    return 'not_found';
  end if;
  if v_old.method = 'online' or v_old.paypal_transaction_id is not null then
    return 'not_manual';
  end if;
  if v_old.person_id is distinct from v_person then
    return 'not_found';
  end if;

  select * into m from public.memberships where person_id = v_old.person_id for update;
  delete from public.payments where id = v_old.id;
  perform public.recompute_membership(v_old.person_id);
  select * into v_after from public.memberships where person_id = v_old.person_id;

  insert into public.payment_changes (payment_id, person_id, action, by_person_id, before, ends_at_before, ends_at_after,
    tier_changed, tier_before, tier_after)
  values (v_old.id, v_old.person_id, 'deleted', me, public.payment_snapshot(v_old), m.ends_at, v_after.ends_at,
    v_after.tier_id is distinct from m.tier_id, m.tier_id, v_after.tier_id);
  return 'deleted';
end;
$$;

revoke execute on function public.membership_ends_by_default() from public, anon, authenticated;
revoke execute on function public.has_live_subscription(uuid) from public, anon, authenticated;
revoke execute on function public.payment_in_current_membership(uuid, timestamptz) from public, anon, authenticated;
revoke execute on function public.recompute_membership_end(uuid) from public, anon, authenticated;
revoke execute on function public.recompute_membership(uuid) from public, anon, authenticated;
revoke execute on function public.renew_membership(uuid, date) from public, anon, authenticated;
grant execute on function public.renew_membership(uuid, date) to service_role;
revoke execute on function public.set_membership_end(uuid, date) from public, anon;
grant execute on function public.set_membership_end(uuid, date) to authenticated;
revoke execute on function public.record_manual_payment(uuid, integer, date, text, uuid, text) from public, anon;
revoke execute on function public.update_payment(uuid, uuid, integer, date, text, text, jsonb) from public, anon;
revoke execute on function public.delete_payment(uuid) from public, anon;
grant execute on function public.record_manual_payment(uuid, integer, date, text, uuid, text) to authenticated;
grant execute on function public.update_payment(uuid, uuid, integer, date, text, text, jsonb) to authenticated;
grant execute on function public.delete_payment(uuid) to authenticated;
