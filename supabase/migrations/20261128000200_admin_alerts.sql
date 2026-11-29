-- Email alerts: Settings picks which admins hear about each kind of notification (the same 13 types as the
-- bell, 20261128000000_admin_notifications.sql). Once a day, at the end of the 10:30 daily run, each admin
-- on any alert gets one email listing the notifications of their types written since their last one, and
-- nothing if there are none. docs/backend/notifications.md, "Email alerts".
--
--   Settings              admin_alert_settings() / set_admin_alerts()
--   the daily run         admin_alert_digests() → send → record_admin_alert_sent()

-- ---------- storage ----------

-- Who's emailed for each type. Admins only: removing an admin takes them off every alert.
create table public.admin_alert_recipients (
  type text not null check (type in (
    'outboxWaiting', 'outboxPastDue', 'outboxFailed',
    'paymentDeclined', 'paymentsStopped', 'paymentUnmatched', 'refunds', 'paymentReceived',
    'memberJoins', 'cancels', 'pausesOrTierChanges', 'unsubscribes', 'referralJoins'
  )),
  person_id uuid not null references public.admins (person_id) on delete cascade,
  primary key (type, person_id)
);

-- Each recipient's last alert email: it covered every notification up to sent_through. Set to the moment
-- they're first put on an alert, so joining one doesn't email them the history.
create table public.admin_alert_sent (
  person_id uuid primary key references public.admins (person_id) on delete cascade,
  sent_through timestamptz not null default now()
);

alter table public.admin_alert_recipients enable row level security;
alter table public.admin_alert_sent enable row level security;
-- Every read and write goes through the functions below.
revoke all on public.admin_alert_recipients from public, anon, authenticated;
revoke all on public.admin_alert_sent from public, anon, authenticated;

-- ---------- Settings ----------

-- Every alert's recipients: {type: [person ids]}, with every type present (an empty list = off).
create function public.admin_alert_settings()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can read email alerts' using errcode = '42501';
  end if;
  return (
    select jsonb_object_agg(t.type, coalesce(r.people, '[]'::jsonb))
    from unnest(array[
      'outboxWaiting', 'outboxPastDue', 'outboxFailed',
      'paymentDeclined', 'paymentsStopped', 'paymentUnmatched', 'refunds', 'paymentReceived',
      'memberJoins', 'cancels', 'pausesOrTierChanges', 'unsubscribes', 'referralJoins'
    ]) as t(type)
    left join (
      select a.type, jsonb_agg(a.person_id order by a.person_id) as people
      from public.admin_alert_recipients a group by a.type
    ) r on r.type = t.type
  );
end;
$$;

-- Saves the recipients of the types given ({type: [person ids]}); types left out stay as they are. Each
-- person must be an admin. One call for the whole Settings save, so it all saves or none of it does.
create function public.set_admin_alerts(p_alerts jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  k text;
  v jsonb;
begin
  if not public.is_admin() then
    raise exception 'Only admins can change email alerts' using errcode = '42501';
  end if;
  if jsonb_typeof(p_alerts) is distinct from 'object' then
    raise exception 'Alerts must be an object of type: [admin ids]' using errcode = '22023';
  end if;
  for k, v in select * from jsonb_each(p_alerts) loop
    if jsonb_typeof(v) is distinct from 'array'
       or exists (select 1 from jsonb_array_elements(v) e where jsonb_typeof(e) <> 'string') then
      raise exception 'Alert % needs a list of admin ids', k using errcode = '22023';
    end if;
    -- The type check on the table refuses an unknown type; this catches one with nobody on it too.
    if k not in ('outboxWaiting', 'outboxPastDue', 'outboxFailed',
      'paymentDeclined', 'paymentsStopped', 'paymentUnmatched', 'refunds', 'paymentReceived',
      'memberJoins', 'cancels', 'pausesOrTierChanges', 'unsubscribes', 'referralJoins') then
      raise exception 'There is no % alert', k using errcode = '22023';
    end if;
    if exists (
      select 1 from jsonb_array_elements_text(v) e(id)
      where not exists (select 1 from public.admins a where a.person_id::text = e.id)
    ) then
      raise exception 'Alerts can only go to admins' using errcode = '22023';
    end if;
    delete from public.admin_alert_recipients where type = k;
    insert into public.admin_alert_recipients (type, person_id)
    select distinct k, e.id::uuid from jsonb_array_elements_text(v) e(id);
  end loop;
  -- New recipients start from now; someone taken off every alert starts again from now if they're put back.
  delete from public.admin_alert_sent s
  where not exists (select 1 from public.admin_alert_recipients r where r.person_id = s.person_id);
  insert into public.admin_alert_sent (person_id)
  select distinct person_id from public.admin_alert_recipients
  on conflict (person_id) do nothing;
end;
$$;

-- ---------- the daily run ----------

-- One row per admin with something to hear about: the notifications of their types written since their
-- last alert email, oldest first. Notifications already marked done are left out (an admin has dealt with
-- them). `through` goes back to record_admin_alert_sent() once the email has gone.
create function public.admin_alert_digests()
returns table (person_id uuid, email text, first_name text, notifications jsonb, through timestamptz)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.email, p.first_name,
         jsonb_agg(jsonb_build_object('id', n.id, 'type', n.type, 'data', n.data, 'occurred_at', n.occurred_at)
                   order by n.occurred_at, n.id),
         max(n.occurred_at)
  from public.admin_alert_sent s
  join public.admins a on a.person_id = s.person_id
  join public.people p on p.id = s.person_id
  join public.admin_notifications n
    on n.occurred_at > s.sent_through and n.occurred_at <= now() and n.done_at is null
  where exists (select 1 from public.admin_alert_recipients r where r.person_id = s.person_id and r.type = n.type)
  group by p.id, p.email, p.first_name
$$;

-- That admin's alert email has gone, covering everything up to p_through. Never moves backwards, so a
-- retry or a second run doesn't send anything twice.
create function public.record_admin_alert_sent(p_person_id uuid, p_through timestamptz)
returns void
language sql security definer set search_path = ''
as $$
  update public.admin_alert_sent set sent_through = greatest(sent_through, p_through)
  where person_id = p_person_id
$$;

-- ---------- access ----------

revoke execute on function public.admin_alert_settings() from public, anon;
revoke execute on function public.set_admin_alerts(jsonb) from public, anon;
revoke execute on function public.admin_alert_digests() from public, anon, authenticated;
revoke execute on function public.record_admin_alert_sent(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.admin_alert_settings() to authenticated;
grant execute on function public.set_admin_alerts(jsonb) to authenticated;
grant execute on function public.admin_alert_digests() to service_role;
grant execute on function public.record_admin_alert_sent(uuid, timestamptz) to service_role;
