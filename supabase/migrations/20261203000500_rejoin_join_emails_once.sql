-- Someone who cancelled and was added again (or whose add was undone and made again) before their join email went
-- had two waiting: the earlier join's occurrence came back to life with the new membership, next to the new join's.
-- The Outbox listed both and both would send.
-- Changed: a join ends whatever join emails were still waiting from an earlier membership, so a person has at most
-- one waiting (pending or paused) occurrence per join email, the one for the membership they have now. Its delay
-- counts from this join, and someone added again with "Send join emails" off gets none. Once one has gone, joining
-- again is a new join and queues again, as before. Tag, date, referral and cancellation emails are untouched.

-- Existing doubles: keep the latest join's. A cancelled one's waiting send goes with it, as it does when an email
-- is unpublished.
with ranked as (
  select o.id, row_number() over (
    partition by o.automatic_email_id, o.person_id
    order by o.event_at desc, o.created_at desc, o.id desc
  ) as n
  from public.email_occurrences o
  where o.trigger in ('join_any', 'join_no_referral', 'join_referral') and o.status in ('pending', 'paused')
), cancelled as (
  update public.email_occurrences o set status = 'cancelled'
  from ranked r where r.id = o.id and r.n > 1
  returning o.id
)
delete from public.email_sends s using cancelled c where s.occurrence_id = c.id and s.status = 'pending';

-- As in 20261128000300_automatic_email_date_trigger.sql, plus the first statement.
create or replace function public.queue_join_occurrences()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  date_email uuid;
begin
  with ended as (
    update public.email_occurrences o set status = 'cancelled'
    where o.person_id = new.person_id
      and o.trigger in ('join_any', 'join_no_referral', 'join_referral')
      and o.status in ('pending', 'paused')
    returning o.id
  )
  delete from public.email_sends s using ended e where s.occurrence_id = e.id and s.status = 'pending';

  if new.join_emails then
    perform public.queue_occurrences(
      array['join_any', 'join_no_referral', 'join_referral'], null, new.person_id,
      'join:' || new.person_id || ':' || extract(epoch from new.joined_at), new.joined_at, '{}'::jsonb);
  end if;
  for date_email in
    select id from public.automatic_emails where state = 'published' and trigger = 'on_date'
  loop
    perform public.queue_date_occurrences(date_email, new.person_id);
  end loop;
  return null;
end;
$$;

revoke execute on function public.queue_join_occurrences() from public, anon, authenticated;
