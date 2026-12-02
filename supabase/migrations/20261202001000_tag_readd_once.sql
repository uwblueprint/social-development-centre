-- A tag removed and added again (Undo, Ctrl+Z, or by hand) queued a second "tag added" occurrence
-- while the first was still waiting, so the person got the same email twice on send day. Now a
-- person has at most one waiting (pending or paused) occurrence per tag-added email. Once that one
-- is resolved or cancelled, adding the tag again is a new event and queues again, as before.

-- Existing duplicates: keep the one an admin approved or edited in the Outbox, else the earliest.
with ranked as (
  select o.id, row_number() over (
    partition by o.automatic_email_id, o.person_id
    order by exists (select 1 from public.email_sends s where s.occurrence_id = o.id) desc, o.event_at, o.created_at, o.id
  ) as n
  from public.email_occurrences o
  where o.trigger = 'tag_added' and o.status in ('pending', 'paused')
)
update public.email_occurrences o set status = 'cancelled'
from ranked r where r.id = o.id and r.n > 1;

create unique index email_occurrences_one_waiting_tag on public.email_occurrences (automatic_email_id, person_id)
  where trigger = 'tag_added' and status in ('pending', 'paused');

-- Unchanged except the conflict target: none, so a clash on the index above is skipped too.
create or replace function public.queue_occurrences(
  p_triggers text[],
  p_tag_id uuid,
  p_person_id uuid,
  p_key text,
  p_event_at timestamptz,
  p_context jsonb
)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.email_occurrences (automatic_email_id, key, trigger, person_id, event_at, context, due_on)
  select e.id, p_key, e.trigger, p_person_id, p_event_at, p_context, d.due
  from public.automatic_emails e,
    lateral (select public.automatic_email_due_on(e.delay_amount, e.delay_unit, p_event_at) as due) d
  where e.state = 'published'
    and e.trigger = any (p_triggers)
    and (e.trigger <> 'tag_added' or e.trigger_tag_id = p_tag_id)
    and d.due >= public.toronto_today()
  on conflict do nothing
$$;
