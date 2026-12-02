-- Gifted memberships, part two: the money (docs/backend/join.md, "Gifted memberships").
-- A gift is money into one pot for free memberships; it never belongs to a recipient and has no tier. A PayPal charge
-- for a join that gifts becomes two rows with the same paypal_transaction_id: 'payment' (their own share, with the
-- tier) and 'gift' (the gift's share, no tier), the fee split in proportion to the cent. A refund or chargeback of
-- that charge splits the same way: the 'refund' or 'reversal' row for their own share and a negative 'gift' row.
-- A charge that isn't what the subscription expects is one row, never split, with needs_review set.
--
-- Safe before the code that uses it deploys: every existing row passes the new checks, the deployed webhook's
-- upserts (on conflict (paypal_transaction_id)) still find their unique key until
-- supabase/after-deploy/20261202002290_gift_keys.sql, and nothing here writes a gift unless asked to.

alter table public.payments
  drop constraint payments_kind_check,
  add constraint payments_kind_check check (kind in ('payment', 'gift', 'refund', 'reversal')),
  drop constraint payment_sign,
  add constraint payment_sign check (
    (kind = 'payment' and amount_cents >= 0)
    or (kind in ('refund', 'reversal') and amount_cents < 0)
    or (kind = 'gift' and amount_cents <> 0)),
  add constraint payments_gift_has_no_tier check (kind <> 'gift' or tier_id is null),
  add column needs_review boolean not null default false;

create unique index payments_transaction_kind_key on public.payments (paypal_transaction_id, kind);

-- Changed: a gift row never takes the subscription's tier.
create or replace function public.payment_tier_from_subscription()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.tier_id is null and new.subscription_id is not null and new.kind <> 'gift' then
    select s.tier_id into new.tier_id from public.subscriptions s where s.id = new.subscription_id;
  end if;
  return new;
end;
$$;

-- Changed: a gift row notifies nobody; the charge's payment, refund or reversal row says it once, for the whole
-- charge (the gift row is written first, so it is counted).
create or replace function public.notify_payment()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_gift integer := 0;
begin
  if new.method <> 'online' or new.kind = 'gift' then
    return new;
  end if;
  begin
    if tg_op = 'INSERT' and new.paypal_transaction_id is not null then
      select coalesce(sum(g.amount_cents), 0) into v_gift from public.payments g
      where g.paypal_transaction_id = new.paypal_transaction_id and g.kind = 'gift';
    end if;
    if tg_op = 'UPDATE' then
      if old.person_id is null and new.person_id is not null then
        update public.admin_notifications set done_at = coalesce(done_at, now())
        where group_key = 'paymentUnmatched:' || new.id;
      end if;
    elsif new.kind = 'payment' and new.person_id is null then
      perform public.notify_admins('paymentUnmatched', 'paymentUnmatched:' || new.id,
        jsonb_build_object('amount', new.amount_cents + v_gift, 'paymentId', new.id));
    elsif new.kind = 'payment' then
      perform public.notify_admins('paymentReceived', 'paymentReceived:' || new.id,
        jsonb_build_object('person', public.notification_person(new.person_id), 'amount', new.amount_cents + v_gift));
    elsif new.person_id is not null then
      perform public.notify_admins('refunds', 'refunds:' || new.id,
        jsonb_build_object('person', public.notification_person(new.person_id),
          'amount', abs(new.amount_cents + v_gift), 'kind', new.kind));
    end if;
  exception when others then
    raise warning 'notify_payment failed for payment %: %', new.id, sqlerrm;
  end;
  return new;
end;
$$;

-- Changed: matching a payment matches the rest of its PayPal charge too (a gift row, never given a tier).
create or replace function public.assign_payment(p_payment_id uuid, p_person_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_txn text;
  v_tier uuid;
begin
  if not public.is_admin() then
    raise exception 'Only admins can assign payments' using errcode = '42501';
  end if;
  if not exists (select 1 from public.memberships where person_id = p_person_id) then
    raise exception 'That person is not a member' using errcode = '22023';
  end if;
  select m.tier_id into v_tier from public.memberships m where m.person_id = p_person_id;

  update public.payments p
  set person_id = p_person_id,
      tier_id = case when p.kind = 'gift' then null else coalesce(p.tier_id, v_tier) end
  where p.id = p_payment_id and p.person_id is null
  returning p.paypal_transaction_id into v_txn;
  if not found then
    raise exception 'That payment is already assigned' using errcode = '22023';
  end if;

  if v_txn is not null then
    update public.payments p
    set person_id = p_person_id,
        tier_id = case when p.kind = 'gift' then null else coalesce(p.tier_id, v_tier) end
    where p.paypal_transaction_id = v_txn and p.id <> p_payment_id and p.person_id is null;
  end if;
end;
$$;

-- A PayPal sale on a subscription that gifts, for exactly the amount it expects in CAD: the gift row and their own
-- payment row, in one go. A repeat adds nothing; a repeat that brings the fee fills it in where it was missing.
create function public.record_gift_sale(
  p_subscription_id uuid,
  p_paypal_transaction_id text,
  p_amount_cents integer,
  p_fee_cents integer,
  p_currency text,
  p_paid_at timestamptz
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  sub public.subscriptions;
  v_gift integer;
  v_gift_fee integer;
begin
  select * into sub from public.subscriptions where id = p_subscription_id;
  if sub.id is null or not sub.gifts_membership or sub.expected_amount_cents is distinct from p_amount_cents
    or p_currency is distinct from 'CAD' or p_paypal_transaction_id is null or p_paid_at is null then
    raise exception 'Not a gift sale this subscription expects' using errcode = '22023';
  end if;
  if p_fee_cents is not null and (p_fee_cents < 0 or p_fee_cents > p_amount_cents) then
    raise exception 'The fee is out of range' using errcode = '22023';
  end if;

  v_gift := p_amount_cents / 2;
  v_gift_fee := round(p_fee_cents::numeric * v_gift / p_amount_cents)::integer;

  insert into public.payments (person_id, subscription_id, tier_id, kind, amount_cents, fee_cents, currency, paid_at, paypal_transaction_id)
  values (sub.person_id, sub.id, null, 'gift', v_gift, v_gift_fee, p_currency, p_paid_at, p_paypal_transaction_id)
  on conflict (paypal_transaction_id, kind) do nothing;
  insert into public.payments (person_id, subscription_id, tier_id, kind, amount_cents, fee_cents, currency, paid_at, paypal_transaction_id)
  values (sub.person_id, sub.id, sub.tier_id, 'payment', p_amount_cents - v_gift, p_fee_cents - v_gift_fee, p_currency, p_paid_at, p_paypal_transaction_id)
  on conflict (paypal_transaction_id, kind) do nothing;

  if p_fee_cents is not null then
    update public.payments
    set fee_cents = case when kind = 'gift' then v_gift_fee else p_fee_cents - v_gift_fee end
    where paypal_transaction_id = p_paypal_transaction_id and kind in ('payment', 'gift') and fee_cents is null;
  end if;
end;
$$;

-- A refund or chargeback of a sale that was split into payment and gift rows: split the same way, in proportion to
-- the cent, their own share as p_kind and the gift's as a negative gift row. Unknown sale or a sale that wasn't split:
-- raises, and the caller records it as one row. A repeat adds nothing.
create function public.record_gift_money_back(
  p_paypal_transaction_id text,
  p_sale_id text,
  p_kind text,
  p_amount_cents integer,
  p_currency text,
  p_paid_at timestamptz
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  own public.payments;
  gift public.payments;
  v_back integer := abs(p_amount_cents);
  v_gift integer;
begin
  if p_kind not in ('refund', 'reversal') or p_paypal_transaction_id is null or p_paid_at is null or v_back = 0 then
    raise exception 'Not a refund or a chargeback' using errcode = '22023';
  end if;
  select * into own from public.payments where paypal_transaction_id = p_sale_id and kind = 'payment';
  select * into gift from public.payments where paypal_transaction_id = p_sale_id and kind = 'gift';
  if own.id is null or gift.id is null then
    raise exception 'Not a split sale' using errcode = '22023';
  end if;

  v_gift := round(v_back::numeric * gift.amount_cents / (own.amount_cents + gift.amount_cents))::integer;

  if v_gift > 0 then
    insert into public.payments (person_id, subscription_id, tier_id, kind, amount_cents, currency, paid_at, paypal_transaction_id)
    values (gift.person_id, gift.subscription_id, null, 'gift', -v_gift, p_currency, p_paid_at, p_paypal_transaction_id)
    on conflict (paypal_transaction_id, kind) do nothing;
  end if;
  if v_back - v_gift > 0 then
    insert into public.payments (person_id, subscription_id, tier_id, kind, amount_cents, currency, paid_at, paypal_transaction_id)
    values (own.person_id, own.subscription_id, own.tier_id, p_kind, -(v_back - v_gift), p_currency, p_paid_at, p_paypal_transaction_id)
    on conflict (paypal_transaction_id, kind) do nothing;
  end if;
end;
$$;

revoke execute on function public.payment_tier_from_subscription() from public, anon, authenticated;
revoke execute on function public.notify_payment() from public, anon, authenticated;
revoke execute on function public.assign_payment(uuid, uuid) from public, anon;
grant execute on function public.assign_payment(uuid, uuid) to authenticated;
revoke execute on function public.record_gift_sale(uuid, text, integer, integer, text, timestamptz) from public, anon, authenticated;
grant execute on function public.record_gift_sale(uuid, text, integer, integer, text, timestamptz) to service_role;
revoke execute on function public.record_gift_money_back(text, text, text, integer, text, timestamptz) from public, anon, authenticated;
grant execute on function public.record_gift_money_back(text, text, text, integer, text, timestamptz) to service_role;
