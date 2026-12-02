-- Manual payments, take two (owner, 2 Dec): a payment covers 12 months from the day it was paid. After every record,
-- change or delete, the membership's end date and tier are worked out again from what is stored now, instead of
-- being moved and put back.
--
--   ends_at = the latest of: 12 months after joining; 12 months after each manual payment recorded during this
--             membership; the next billing date of a live PayPal subscription.
--   tier    = while PayPal isn't billing them: the tier of their newest manual payment with a tier (by paid date,
--             then when it was recorded) during this membership; with none left, the tier they had before a manual
--             payment first set it. While PayPal is billing them, the tier is PayPal's and is never touched.
--
-- "Live" means a subscription PayPal holds and can bill: active, payment_problem, suspended or cancelling. A pending
-- one (a checkout nobody finished) doesn't count.

alter table public.memberships
  add column tier_before_manual uuid,
  add column tier_set_by_manual boolean not null default false;

create or replace function public.has_live_subscription(p_person_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.subscriptions s where s.person_id = p_person_id
    and s.status in ('active', 'payment_problem', 'suspended', 'cancelling'))
$$;

create function public.recompute_membership(p_person_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  m public.memberships;
  v_ends date;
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

  v_ends := greatest(
    ((m.joined_at at time zone 'America/Toronto')::date + interval '12 months')::date,
    (select max(((p.paid_at at time zone 'America/Toronto')::date + interval '12 months')::date)
     from public.payments p
     where p.person_id = p_person_id and p.method <> 'online' and p.kind = 'payment' and p.created_at >= m.joined_at),
    (select max((s.next_billing_at at time zone 'America/Toronto')::date)
     from public.subscriptions s
     where s.person_id = p_person_id and s.status in ('active', 'payment_problem', 'suspended', 'cancelling')
       and s.next_billing_at is not null)
  );

  v_target := m.tier_id;
  v_base := m.tier_before_manual;
  v_flag := m.tier_set_by_manual;
  if not public.has_live_subscription(p_person_id) then
    select p.tier_id into v_newest
    from public.payments p
    where p.person_id = p_person_id and p.method <> 'online' and p.kind = 'payment' and p.created_at >= m.joined_at
      and p.tier_id is not null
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
  set ends_at = v_ends,
      tier_id = v_target,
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

-- Records a cash, cheque or e-transfer payment for a member and returns its id. While PayPal is billing them the
-- payment takes their current tier, whatever was asked. Bad input raises 22023 with the reason in the detail: amount,
-- method, date, note, tier or not_member.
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
  if p_paid_on is null or p_paid_on > public.toronto_today() then
    raise exception 'The date must be today or earlier' using errcode = '22023', detail = 'date';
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

-- Fixes a mistaken manual payment. p_was holds the values the form was opened with (any of amount_cents, paid_on,
-- method, tier_id, note); if the stored payment no longer matches them, nothing is saved.
--   updated     saved (also when nothing changed)
--   not_found   no such payment
--   not_manual  a PayPal payment, which can't be changed here
--   conflict    someone changed it since the form was opened
--   invalid     amount not over 0, another method, a date after today, a note over 2,000 characters, or a tier that
--               doesn't exist or is deleted (a deleted tier is kept only when it's already the payment's or the member's)
-- While PayPal is billing them the payment keeps its tier. A deleted person's payment gets no note.
drop function public.update_payment(uuid, uuid, integer, date, text, text);
create function public.update_payment(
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
  v_old public.payments;
  v_new public.payments;
  m public.memberships;
  v_after public.memberships;
  t public.tiers;
begin
  if not public.is_admin() then
    raise exception 'Only admins can change payments' using errcode = '42501';
  end if;

  select * into v_old from public.payments where id = p_payment_id for update;
  if v_old.id is null then
    return 'not_found';
  end if;
  if v_old.method = 'online' or v_old.paypal_transaction_id is not null then
    return 'not_manual';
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

  perform 1 from public.people where id = v_old.person_id for key share;
  select * into m from public.memberships where person_id = v_old.person_id for update;
  if exists (select 1 from public.people where id = v_old.person_id and deleted_at is not null) then
    v_note := null;
  end if;

  if p_amount_cents is null or p_amount_cents <= 0
    or p_method is null or p_method not in ('cash', 'cheque', 'etransfer')
    or p_paid_on is null or p_paid_on > public.toronto_today()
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

-- Deletes a manual payment recorded by mistake. Not a refund. The end date and tier are then worked out again.
--   deleted     gone
--   not_found   no such payment (or already deleted)
--   not_manual  a PayPal payment, which can't be deleted
create or replace function public.delete_payment(p_payment_id uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := public.current_person_id();
  v_old public.payments;
  m public.memberships;
  v_after public.memberships;
begin
  if not public.is_admin() then
    raise exception 'Only admins can delete payments' using errcode = '42501';
  end if;

  select * into v_old from public.payments where id = p_payment_id for update;
  if v_old.id is null then
    return 'not_found';
  end if;
  if v_old.method = 'online' or v_old.paypal_transaction_id is not null then
    return 'not_manual';
  end if;

  perform 1 from public.people where id = v_old.person_id for key share;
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

-- A sale or refund written without a tier (a webhook deployed before payments.tier_id, or any other writer) takes its
-- subscription's tier, the same rule as the back-fill. A row that already has a tier is left as it is.
create function public.payment_tier_from_subscription()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.tier_id is null and new.subscription_id is not null then
    select s.tier_id into new.tier_id from public.subscriptions s where s.id = new.subscription_id;
  end if;
  return new;
end;
$$;

create trigger payment_tier_from_subscription before insert on public.payments
for each row execute function public.payment_tier_from_subscription();

update public.payments p
set tier_id = s.tier_id
from public.subscriptions s
where s.id = p.subscription_id and p.tier_id is null and s.tier_id is not null;

revoke execute on function public.recompute_membership(uuid) from public, anon, authenticated;
revoke execute on function public.has_live_subscription(uuid) from public, anon, authenticated;
revoke execute on function public.payment_tier_from_subscription() from public, anon, authenticated;
revoke execute on function public.record_manual_payment(uuid, integer, date, text, uuid, text) from public, anon;
revoke execute on function public.update_payment(uuid, uuid, integer, date, text, text, jsonb) from public, anon;
revoke execute on function public.delete_payment(uuid) from public, anon;
grant execute on function public.record_manual_payment(uuid, integer, date, text, uuid, text) to authenticated;
grant execute on function public.update_payment(uuid, uuid, integer, date, text, text, jsonb) to authenticated;
grant execute on function public.delete_payment(uuid) to authenticated;
