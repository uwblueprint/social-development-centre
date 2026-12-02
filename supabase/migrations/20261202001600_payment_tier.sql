-- The tier each payment was for, kept on the payment so renames, price changes and deleted tiers don't move it.
-- The PayPal webhook copies it from the subscription on a sale and from the original sale on a refund or a
-- chargeback; assign_payment fills it from the member's tier when it isn't known yet.

alter table public.payments add column tier_id uuid references public.tiers (id);

update public.payments p
set tier_id = s.tier_id
from public.subscriptions s
where s.id = p.subscription_id and p.tier_id is null and s.tier_id is not null;

-- Changed: a payment that doesn't know its tier takes the member's.
create or replace function public.assign_payment(p_payment_id uuid, p_person_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can assign payments' using errcode = '42501';
  end if;
  if not exists (select 1 from public.memberships where person_id = p_person_id) then
    raise exception 'That person is not a member' using errcode = '22023';
  end if;

  update public.payments p
  set person_id = p_person_id,
      tier_id = coalesce(p.tier_id, (select m.tier_id from public.memberships m where m.person_id = p_person_id))
  where p.id = p_payment_id and p.person_id is null;
  if not found then
    raise exception 'That payment is already assigned' using errcode = '22023';
  end if;
end;
$$;

revoke execute on function public.assign_payment(uuid, uuid) from public, anon;
grant execute on function public.assign_payment(uuid, uuid) to authenticated;
