-- The notifications digest's new layout (docs/backend/system-emails.md, section 3). admin_alert_digests() now also
-- returns the To do notifications still open, however old, so an Outbox notification that stays open without
-- changing is listed every day until it's done. Still one row per admin only when something of their types is new
-- since their last digest, so nothing new still means no email.
--
-- Changed from 20261128000200_admin_alerts.sql:
--   each notification carries `new` (newer than the last digest)
--   paymentsStopped also carries `contact`: the person's address and first name, for "Email {first name}"
--   `since` is the last digest's sent_through, for "New notifications since …"
--   `through` is the newest new notification, as before (an old To do never moves it)
--   an old To do about someone since deleted isn't repeated
--
-- The To do types match TODO_TYPES in src/features/notifications/alerts.ts.

drop function public.admin_alert_digests();

create function public.admin_alert_digests()
returns table (person_id uuid, email text, first_name text, notifications jsonb, since timestamptz, through timestamptz)
language sql stable security definer set search_path = ''
as $$
  with mine as (
    select s.person_id, s.sent_through, n.id, n.type, n.data, n.occurred_at,
           n.occurred_at > s.sent_through as is_new
    from public.admin_alert_sent s
    join public.admins a on a.person_id = s.person_id
    join public.admin_notifications n
      on n.done_at is null and n.occurred_at <= now()
     and (n.occurred_at > s.sent_through
          or (n.type in ('outboxWaiting', 'outboxPastDue', 'outboxFailed', 'paymentsStopped', 'paymentUnmatched')
              and not exists (select 1 from public.people d
                              where d.id::text = n.data -> 'person' ->> 'id' and d.deleted_at is not null)))
    where exists (select 1 from public.admin_alert_recipients r where r.person_id = s.person_id and r.type = n.type)
  )
  select p.id, p.email, p.first_name,
         jsonb_agg(
           jsonb_build_object('id', m.id, 'type', m.type, 'data', m.data, 'occurred_at', m.occurred_at, 'new', m.is_new)
           || coalesce(c.contact, '{}'::jsonb)
           order by m.occurred_at, m.id),
         m.sent_through,
         max(m.occurred_at) filter (where m.is_new)
  from mine m
  join public.people p on p.id = m.person_id
  left join lateral (
    select jsonb_build_object('contact', jsonb_build_object('email', q.email, 'first_name', q.first_name)) as contact
    from public.people q
    where m.type = 'paymentsStopped' and q.id::text = m.data -> 'person' ->> 'id' and q.deleted_at is null
  ) c on true
  group by p.id, p.email, p.first_name, m.sent_through
  having bool_or(m.is_new)
$$;

-- A new function can be run by everyone; this one is for the daily run only, as before.
revoke execute on function public.admin_alert_digests() from public, anon, authenticated;
grant execute on function public.admin_alert_digests() to service_role;
