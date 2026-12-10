-- remove_member is the Undo of Add person: it takes off the membership the add made. It deleted that membership
-- whatever hung on it, so undoing an add after a payment was recorded left a payment with no membership (the person
-- gone from People, the money still counted on Payments), and undoing the add of someone who had cancelled deleted
-- their cancellation history too.
-- Changed: refused with 22023, and nothing is deleted, when the person has any payment (recorded by an admin, from
-- PayPal, a gifted membership's share, money back), a PayPal subscription that isn't cancelled, or a cancelled
-- membership on record. Cancel membership and Delete are the ways to take such a person off.
create or replace function public.remove_member(p_person_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can remove members' using errcode = '42501';
  end if;

  -- record_manual_payment and end_membership lock the same row, so neither lands between the check and the delete.
  perform 1 from public.memberships where person_id = p_person_id for update;
  if exists (select 1 from public.payments where person_id = p_person_id)
    or exists (
      select 1 from public.subscriptions
      where person_id = p_person_id and status in ('pending', 'active', 'payment_problem', 'suspended', 'cancelling')
    )
    or exists (select 1 from public.membership_cancellations where person_id = p_person_id) then
    raise exception 'This person has payments or an earlier membership' using errcode = '22023';
  end if;

  delete from public.memberships where person_id = p_person_id;
end;
$$;

revoke execute on function public.remove_member(uuid) from public, anon;
grant execute on function public.remove_member(uuid) to authenticated;
