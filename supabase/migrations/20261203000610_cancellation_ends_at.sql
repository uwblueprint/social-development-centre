-- The end date of the membership a cancellation ended, so Payments can keep counting an expired manual payer as
-- gone from the day after it, as it did while the membership was still there. Null on rows from before this.

alter table public.membership_cancellations add column ends_at date;

-- Changed: also records the membership's end date.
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

  insert into public.membership_cancellations (person_id, joined_at, tier_id, cancelled_by, source, reason, email_settled_at, ends_at)
  values (p_person_id, ended.joined_at, ended.tier_id, p_by, p_source, reason, case when p_source = 'expired' then now() end,
    ended.ends_at);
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

revoke execute on function public.end_membership(uuid, text, text, uuid) from public, anon, authenticated;
