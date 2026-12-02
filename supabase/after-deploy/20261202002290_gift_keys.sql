-- Gifted memberships, part three. Run ONLY after the code from the gifted memberships change is live (docs/backend/join.md,
-- "Gifted memberships"): code from before it upserts on (paypal_transaction_id) and on (tier_id, price_cad, live), and
-- fails without these keys. Gifts stay hidden and refused until this has run (gifts_ready()).
--
-- payments: one row per PayPal transaction and kind (payments_transaction_kind_key), so a sale can be a payment and a
-- gift. tier_plans: one plan per tier, price, environment and gift choice.

do $$
declare
  r record;
begin
  for r in
    select c.conname, c.conrelid::regclass as tbl
    from pg_constraint c
    where c.contype in ('u', 'p')
      and c.conrelid in ('public.payments'::regclass, 'public.tier_plans'::regclass)
      and (select array_agg(a.attname::text order by a.attname)
           from unnest(c.conkey) k join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k)
          in (array['paypal_transaction_id'], array['live', 'price_cad', 'tier_id'])
  loop
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
  end loop;
end;
$$;

alter table public.tier_plans add constraint tier_plans_pkey primary key using index tier_plans_plan_key;

do $$
begin
  if not public.gifts_ready() then
    raise exception 'A unique key gifts can''t share is still there';
  end if;
end;
$$;
