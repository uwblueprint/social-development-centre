-- An admin's own unsubscribe no longer notifies the admins. A member's own unsubscribe and a spam complaint
-- still do; imports still don't. As 20261128000000_admin_notifications otherwise.
create or replace function public.notify_subscription_event()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.kind <> 'unsubscribed' or new.detail in ('imported', 'admin') then
    return new;
  end if;
  begin
    perform public.notify_admins('unsubscribes', 'unsubscribes:' || new.id,
      jsonb_build_object('person', public.notification_person(new.person_id)), new.at);
  exception when others then
    raise warning 'notify_subscription_event failed for subscription event %: %', new.id, sqlerrm;
  end;
  return new;
end;
$$;

revoke execute on function public.notify_subscription_event() from public, anon, authenticated;

-- memberJoins carries the signup link's name as data.source when complete_join, in this same transaction,
-- activated a subscription whose join request came through a link. As 20261128000000 otherwise.
create or replace function public.notify_member_event()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  referrer uuid;
  link_name text;
begin
  if new.kind <> 'joined' or not coalesce(new.join_emails, false) then
    return new;
  end if;
  -- A notification must never stop the join itself.
  begin
    if new.referral_id is null then
      select l.name into link_name
      from public.join_requests j
      join public.subscriptions s on s.id = j.subscription_id
      join public.signup_links l on l.id = j.signup_link_id
      where s.person_id = new.person_id and s.status = 'active' and s.updated_at = now()
      order by j.created_at desc
      limit 1;
      perform public.notify_admins('memberJoins', 'memberJoins:' || new.id,
        jsonb_build_object('person', public.notification_person(new.person_id))
          || case when link_name is null then '{}'::jsonb else jsonb_build_object('source', link_name) end,
        new.created_at);
    else
      select r.referrer_id into referrer from public.referrals r where r.id = new.referral_id;
      perform public.notify_admins('referralJoins', 'referralJoins:' || new.id,
        jsonb_build_object(
          'person', public.notification_person(new.person_id),
          'referrer', public.notification_person(referrer)
        ), new.created_at);
    end if;
  exception when others then
    raise warning 'notify_member_event failed for member event %: %', new.id, sqlerrm;
  end;
  return new;
end;
$$;

revoke execute on function public.notify_member_event() from public, anon, authenticated;
