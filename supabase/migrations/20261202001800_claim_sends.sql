-- Two runs at once (the cron and a forced run, or a retried call) both read email_deliveries() and sent the same
-- emails. The run now claims its sends a few at a time with claim_sends(): a claimed send is kept from other runs
-- for 15 minutes, so one whose run died is handed out again after that. It hands out exactly what
-- email_deliveries() would, which stays as it is for the code deployed before this.
--
-- No data changes when it's applied. Safe to run as is on sdc-dev and production.

alter table public.email_sends add column claimed_at timestamptz;

create function public.claim_sends(p_limit integer)
returns table (
  send_id uuid,
  to_email text,
  subject text,
  subject_doc jsonb,
  body jsonb,
  fields jsonb,
  unsubscribe_token uuid,
  can_refer boolean
)
language sql security definer set search_path = ''
as $$
  with due as (
    select d.*, s.due_on, s.created_at
    from public.email_sends s
    join public.email_deliveries() d on d.send_id = s.id
    where s.status = 'sending'
      and (s.claimed_at is null or s.claimed_at < now() - interval '15 minutes')
    order by s.due_on, s.created_at, s.id
    limit p_limit
    for update of s skip locked
  ),
  claimed as (
    update public.email_sends s set claimed_at = now()
    from due where s.id = due.send_id
    returning s.id
  )
  select due.send_id, due.to_email, due.subject, due.subject_doc, due.body, due.fields, due.unsubscribe_token,
         due.can_refer
  from due join claimed on claimed.id = due.send_id
  order by due.due_on, due.created_at, due.send_id
$$;

revoke execute on function public.claim_sends(integer) from public, anon, authenticated;
grant execute on function public.claim_sends(integer) to service_role;
