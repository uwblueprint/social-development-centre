-- Payments an admin records by hand: cash, cheque or e-transfer (docs/product/payment-edit-states.md). Only these
-- can be edited or deleted, and only to fix a mistaken entry: nothing here gives money back. PayPal's rows stay
-- PayPal's record.

alter table public.payments
  add column method text not null default 'online' check (method in ('online', 'cash', 'cheque', 'etransfer')),
  add column note text check (note is null or (note = btrim(note) and note <> '' and length(note) <= 2000)),
  add column recorded_by uuid references public.people (id) on delete set null,
  alter column paypal_transaction_id drop not null,
  add constraint payments_online_has_paypal_id check (method <> 'online' or paypal_transaction_id is not null),
  add constraint payments_manual_has_no_paypal_id check (method = 'online' or paypal_transaction_id is null);

-- Who recorded, changed or deleted a manual payment, and what that did to the membership, so a delete can put the
-- end date and tier back. Admins read it; only the functions below write it.
create table public.payment_changes (
  id bigint generated always as identity primary key,
  payment_id uuid not null,
  person_id uuid references public.people (id),
  action text not null check (action in ('recorded', 'updated', 'deleted')),
  by_person_id uuid references public.people (id) on delete set null,
  at timestamptz not null default now(),
  before jsonb,
  after jsonb,
  ends_at_before date,
  ends_at_after date,
  tier_changed boolean not null default false,
  tier_before uuid references public.tiers (id),
  tier_after uuid references public.tiers (id)
);
create index payment_changes_payment on public.payment_changes (payment_id, id desc);
create index payment_changes_person on public.payment_changes (person_id);
alter table public.payment_changes enable row level security;
create policy "Admins see payment changes" on public.payment_changes for select to authenticated
  using ((select public.is_admin()));
revoke all on public.payment_changes from public, anon, authenticated;
grant select on public.payment_changes to authenticated;

create function public.payment_snapshot(p public.payments)
returns jsonb
language sql immutable set search_path = ''
as $$
  select jsonb_build_object('amount_cents', p.amount_cents, 'paid_at', p.paid_at, 'method', p.method,
    'tier_id', p.tier_id, 'note', p.note, 'recorded_by', p.recorded_by)
$$;

-- Someone PayPal is still charging (or about to): their tier only changes by cancelling and joining again.
create function public.has_live_subscription(p_person_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.subscriptions s where s.person_id = p_person_id
    and s.status in ('pending', 'active', 'payment_problem', 'suspended', 'cancelling'))
$$;

-- Records a cash, cheque or e-transfer payment for a member and returns its id. The membership then runs 12 months
-- past the later of its end date and the payment date. A tier makes the payment count under it and becomes the
-- member's tier, unless PayPal is charging them. Bad input raises 22023 with the reason in the detail: amount,
-- method, date, note, tier or not_member.
create function public.record_manual_payment(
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
  v_payment public.payments;
  v_ends date;
  v_tier_changed boolean := false;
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

  select ms.* into m from public.memberships ms join public.people p on p.id = ms.person_id
  where ms.person_id = p_person_id and p.deleted_at is null
  for update of ms;
  if m.person_id is null then
    raise exception 'That person is not a member' using errcode = '22023', detail = 'not_member';
  end if;

  if p_tier_id is not null then
    select * into t from public.tiers where id = p_tier_id;
    if t.id is null or (t.archived_at is not null and m.tier_id is distinct from p_tier_id) then
      raise exception 'That tier can''t be chosen' using errcode = '22023', detail = 'tier';
    end if;
  end if;

  insert into public.payments (person_id, kind, amount_cents, fee_cents, currency, paid_at, method, note, tier_id, recorded_by)
  values (p_person_id, 'payment', p_amount_cents, 0, 'CAD', (p_paid_on + time '12:00') at time zone 'America/Toronto',
    p_method, v_note, p_tier_id, me)
  returning * into v_payment;

  v_ends := (greatest(m.ends_at, p_paid_on) + interval '12 months')::date;
  if p_tier_id is not null and m.tier_id is distinct from p_tier_id and not public.has_live_subscription(p_person_id) then
    v_tier_changed := true;
    update public.memberships set tier_id = p_tier_id, tier_chosen_at = now(), ends_at = v_ends where person_id = p_person_id;
    insert into public.member_events (person_id, kind, at, tier_id, tier_name) values (p_person_id, 'tier_chosen', now(), t.id, t.name);
  else
    update public.memberships set ends_at = v_ends where person_id = p_person_id;
  end if;

  insert into public.payment_changes (payment_id, person_id, action, by_person_id, after, ends_at_before, ends_at_after,
    tier_changed, tier_before, tier_after)
  values (v_payment.id, p_person_id, 'recorded', me, public.payment_snapshot(v_payment), m.ends_at, v_ends,
    v_tier_changed, case when v_tier_changed then m.tier_id end, case when v_tier_changed then p_tier_id end);
  return v_payment.id;
end;
$$;

-- Fixes a mistaken manual payment: its tier, amount, date, method and note (a blank note clears it). Not a refund.
--   updated     saved (also when nothing changed)
--   not_found   no such payment
--   not_manual  a PayPal payment, which can't be changed here
--   invalid     amount not over 0, another method, a date after today, a note over 2,000 characters, or a tier that
--               doesn't exist or is deleted (a deleted tier is kept only when it's already the payment's or the member's)
-- A new date moves the membership's end date with it, when nothing else has moved it since. On their latest payment
-- the tier also becomes the member's, unless PayPal is charging them or the tier is deleted.
create function public.update_payment(
  p_payment_id uuid,
  p_tier_id uuid,
  p_amount_cents integer,
  p_paid_on date,
  p_method text,
  p_note text default null
)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := public.current_person_id();
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_old public.payments;
  v_new public.payments;
  m public.memberships;
  t public.tiers;
  eff public.payment_changes;
  v_ends_before date;
  v_ends_after date;
  v_tier_changed boolean := false;
  v_tier_before uuid;
  v_tier_after uuid;
  v_latest boolean;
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

  select ms.* into m from public.memberships ms where ms.person_id = v_old.person_id for update;

  if p_amount_cents is null or p_amount_cents <= 0
    or p_method is null or p_method not in ('cash', 'cheque', 'etransfer')
    or p_paid_on is null or p_paid_on > public.toronto_today()
    or length(v_note) > 2000 then
    return 'invalid';
  end if;
  if p_tier_id is not null then
    select * into t from public.tiers where id = p_tier_id;
    if t.id is null or (t.archived_at is not null and v_old.tier_id is distinct from p_tier_id and m.tier_id is distinct from p_tier_id) then
      return 'invalid';
    end if;
  end if;

  update public.payments
  set tier_id = p_tier_id,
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

  select * into eff from public.payment_changes where payment_id = v_old.id and action <> 'deleted' order by id desc limit 1;

  if m.person_id is not null and eff.ends_at_after is not null and m.ends_at = eff.ends_at_after then
    v_ends_before := eff.ends_at_before;
    v_ends_after := (greatest(eff.ends_at_before, p_paid_on) + interval '12 months')::date;
    update public.memberships set ends_at = v_ends_after where person_id = m.person_id;
  end if;

  if m.person_id is not null and eff.tier_changed and m.tier_id is not distinct from eff.tier_after then
    v_tier_changed := true;
    v_tier_before := eff.tier_before;
    v_tier_after := eff.tier_after;
  end if;

  select p.id = v_new.id into v_latest from public.payments p
  where p.person_id = v_new.person_id and p.kind = 'payment'
  order by p.paid_at desc, p.created_at desc, p.id desc limit 1;

  if v_latest and m.person_id is not null and p_tier_id is not null and t.archived_at is null
    and m.tier_id is distinct from p_tier_id and not public.has_live_subscription(m.person_id) then
    v_tier_before := case when v_tier_changed then v_tier_before else m.tier_id end;
    v_tier_changed := true;
    v_tier_after := p_tier_id;
    update public.memberships set tier_id = p_tier_id, tier_chosen_at = now() where person_id = m.person_id;
    insert into public.member_events (person_id, kind, at, tier_id, tier_name) values (m.person_id, 'tier_chosen', now(), t.id, t.name);
  end if;

  insert into public.payment_changes (payment_id, person_id, action, by_person_id, before, after, ends_at_before, ends_at_after,
    tier_changed, tier_before, tier_after)
  values (v_old.id, v_old.person_id, 'updated', me, public.payment_snapshot(v_old), public.payment_snapshot(v_new),
    v_ends_before, v_ends_after, v_tier_changed, v_tier_before, v_tier_after);
  return 'updated';
end;
$$;

-- Deletes a manual payment recorded by mistake. Not a refund. The membership's end date and tier go back to what
-- they were before the payment, when nothing else has changed them since.
--   deleted     gone
--   not_found   no such payment (or already deleted)
--   not_manual  a PayPal payment, which can't be deleted
create function public.delete_payment(p_payment_id uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := public.current_person_id();
  v_old public.payments;
  m public.memberships;
  eff public.payment_changes;
  v_name text;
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

  select ms.* into m from public.memberships ms where ms.person_id = v_old.person_id for update;
  select * into eff from public.payment_changes where payment_id = v_old.id and action <> 'deleted' order by id desc limit 1;

  if m.person_id is not null and eff.ends_at_after is not null and m.ends_at = eff.ends_at_after then
    update public.memberships set ends_at = eff.ends_at_before where person_id = m.person_id;
  end if;
  if m.person_id is not null and eff.tier_changed and m.tier_id is not distinct from eff.tier_after then
    update public.memberships set tier_id = eff.tier_before, tier_chosen_at = now() where person_id = m.person_id;
    select name into v_name from public.tiers where id = eff.tier_before;
    if v_name is not null then
      insert into public.member_events (person_id, kind, at, tier_id, tier_name) values (m.person_id, 'tier_chosen', now(), eff.tier_before, v_name);
    end if;
  end if;

  delete from public.payments where id = v_old.id;
  insert into public.payment_changes (payment_id, person_id, action, by_person_id, before)
  values (v_old.id, v_old.person_id, 'deleted', me, public.payment_snapshot(v_old));
  return 'deleted';
end;
$$;

-- Changed: an admin recording a payment by hand doesn't notify the admins (as with an admin's own cancel).
create or replace function public.notify_payment()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.method <> 'online' then
    return new;
  end if;
  begin
    if tg_op = 'UPDATE' then
      if old.person_id is null and new.person_id is not null then
        update public.admin_notifications set done_at = coalesce(done_at, now())
        where group_key = 'paymentUnmatched:' || new.id;
      end if;
    elsif new.kind = 'payment' and new.person_id is null then
      perform public.notify_admins('paymentUnmatched', 'paymentUnmatched:' || new.id,
        jsonb_build_object('amount', new.amount_cents, 'paymentId', new.id));
    elsif new.kind = 'payment' then
      perform public.notify_admins('paymentReceived', 'paymentReceived:' || new.id,
        jsonb_build_object('person', public.notification_person(new.person_id), 'amount', new.amount_cents));
    elsif new.person_id is not null then
      perform public.notify_admins('refunds', 'refunds:' || new.id,
        jsonb_build_object('person', public.notification_person(new.person_id),
          'amount', abs(new.amount_cents), 'kind', new.kind));
    end if;
  exception when others then
    raise warning 'notify_payment failed for payment %: %', new.id, sqlerrm;
  end;
  return new;
end;
$$;

-- A deleted person's payments stay, but the notes on them go with their other notes.
create function public.forget_payment_notes()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.payments set note = null where person_id = new.id and note is not null;
  update public.payment_changes
  set before = case when before ? 'note' then jsonb_set(before, '{note}', 'null'::jsonb) end,
      after = case when after ? 'note' then jsonb_set(after, '{note}', 'null'::jsonb) end
  where person_id = new.id;
  return new;
end;
$$;

create trigger forget_payment_notes after update of deleted_at on public.people
for each row when (old.deleted_at is null and new.deleted_at is not null)
execute function public.forget_payment_notes();

revoke execute on function public.record_manual_payment(uuid, integer, date, text, uuid, text) from public, anon;
revoke execute on function public.update_payment(uuid, uuid, integer, date, text, text) from public, anon;
revoke execute on function public.delete_payment(uuid) from public, anon;
grant execute on function public.record_manual_payment(uuid, integer, date, text, uuid, text) to authenticated;
grant execute on function public.update_payment(uuid, uuid, integer, date, text, text) to authenticated;
grant execute on function public.delete_payment(uuid) to authenticated;
revoke execute on function public.has_live_subscription(uuid) from public, anon, authenticated;
revoke execute on function public.payment_snapshot(public.payments) from public, anon, authenticated;
revoke execute on function public.notify_payment() from public, anon, authenticated;
revoke execute on function public.forget_payment_notes() from public, anon, authenticated;
