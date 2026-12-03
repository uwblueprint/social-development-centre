-- Filling in PayPal fees that never arrived (docs/backend/payments.md, "Missing fees"). A sale whose webhook carried
-- no fee stays at fee_cents null unless PayPal sends that sale again. The daily run now asks PayPal for the fee of a
-- few such sales; these functions are how it reads which sales and writes the fee.
--
-- Only fee_cents (where it is null) and fee_checked_at are ever written: never an amount, a date, a person or a tier.
-- Safe before the code that uses it deploys: one nullable column nothing else reads, and functions nothing else calls.

alter table public.payments add column fee_checked_at timestamptz;

-- PayPal sales with no fee yet, one row per PayPal transaction (a gift sale is two rows of one transaction), the ones
-- never asked about first, then the ones asked about longest ago. Only sales of a subscription can be looked up.
-- A transaction with a fee on one of its rows and none on the other is left out: nothing is guessed.
create function public.payments_missing_fee(p_limit integer)
returns table (paypal_transaction_id text, paypal_subscription_id text, amount_cents integer, currency text, paid_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select p.paypal_transaction_id, min(s.paypal_subscription_id), sum(p.amount_cents)::integer, min(p.currency), min(p.paid_at)
  from public.payments p
  join public.subscriptions s on s.id = p.subscription_id
  where p.method = 'online' and p.kind in ('payment', 'gift') and p.amount_cents > 0
  group by p.paypal_transaction_id
  having bool_and(p.fee_cents is null) and count(distinct p.currency) = 1 and count(distinct s.paypal_subscription_id) = 1
  order by min(p.fee_checked_at) nulls first, min(p.paid_at), p.paypal_transaction_id
  limit least(greatest(coalesce(p_limit, 0), 0), 50)
$$;

-- Writes PayPal's fee for one sale, only where no fee is stored, and only when PayPal's amount and currency for that
-- transaction are exactly what is stored (p_gross_cents is PayPal's own total). A gift sale's fee is split as
-- record_gift_sale splits it: the gift's share is round(fee x gift / total), their own share is the rest.
-- Returns how many rows got a fee: 0 when there is nothing to fill or the amounts don't match. A repeat fills nothing.
create function public.fill_payment_fee(p_paypal_transaction_id text, p_gross_cents integer, p_fee_cents integer, p_currency text)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_rows integer;
  v_unfilled integer;
  v_total integer;
  v_gift integer;
  v_currencies integer;
  v_currency text;
  v_gift_fee integer;
  v_filled integer;
begin
  if p_paypal_transaction_id is null or p_currency is null or p_gross_cents is null or p_gross_cents <= 0
    or p_fee_cents is null or p_fee_cents < 0 or p_fee_cents > p_gross_cents then
    raise exception 'Not a fee for a sale' using errcode = '22023';
  end if;

  perform 1 from public.payments p
  where p.paypal_transaction_id = p_paypal_transaction_id and p.method = 'online' and p.kind in ('payment', 'gift') and p.amount_cents > 0
  for update;

  select count(*), count(*) filter (where p.fee_cents is null), coalesce(sum(p.amount_cents), 0),
    coalesce(sum(p.amount_cents) filter (where p.kind = 'gift'), 0), count(distinct p.currency), min(p.currency)
  into v_rows, v_unfilled, v_total, v_gift, v_currencies, v_currency
  from public.payments p
  where p.paypal_transaction_id = p_paypal_transaction_id and p.method = 'online' and p.kind in ('payment', 'gift') and p.amount_cents > 0;

  if v_rows = 0 or v_unfilled <> v_rows or v_currencies <> 1 or v_currency <> p_currency or v_total <> p_gross_cents then
    return 0;
  end if;

  v_gift_fee := round(p_fee_cents::numeric * v_gift / v_total)::integer;
  update public.payments p
  set fee_cents = case when p.kind = 'gift' then v_gift_fee else p_fee_cents - v_gift_fee end
  where p.paypal_transaction_id = p_paypal_transaction_id and p.method = 'online' and p.kind in ('payment', 'gift') and p.amount_cents > 0
    and p.fee_cents is null;
  get diagnostics v_filled = row_count;
  return v_filled;
end;
$$;

-- PayPal was asked about these sales and gave no fee to store: they go to the back of the queue.
create function public.mark_payment_fees_checked(p_paypal_transaction_ids text[])
returns void
language sql security definer set search_path = ''
as $$
  update public.payments p set fee_checked_at = now()
  where p.paypal_transaction_id = any (p_paypal_transaction_ids) and p.method = 'online' and p.kind in ('payment', 'gift')
    and p.amount_cents > 0 and p.fee_cents is null
$$;

revoke execute on function public.payments_missing_fee(integer) from public, anon, authenticated;
grant execute on function public.payments_missing_fee(integer) to service_role;
revoke execute on function public.fill_payment_fee(text, integer, integer, text) from public, anon, authenticated;
grant execute on function public.fill_payment_fee(text, integer, integer, text) to service_role;
revoke execute on function public.mark_payment_fees_checked(text[]) from public, anon, authenticated;
grant execute on function public.mark_payment_fees_checked(text[]) to service_role;
