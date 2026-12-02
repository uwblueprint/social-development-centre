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
