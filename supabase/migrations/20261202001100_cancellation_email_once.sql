-- A member who cancels gets one cancellation email (decided 2 Dec 2026). When a published "a member cancels"
-- automatic email is going to reach them on its own, "Your SDC membership is cancelled" is settled unsent.
-- The occurrence is queued by a trigger in the same transaction as the cancellation, so this already holds
-- for the send made straight after the cancel. No data changes: rows settled before this keep their state.

alter table public.membership_cancellations add column email_superseded boolean not null default false;

-- Sent, being sent, or still to go on its own: published, not waiting for approval, and the person still
-- matches and can be emailed by it.
create function public.cancellation_email_covered(p_cancellation_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.email_occurrences o
    join public.automatic_emails e on e.id = o.automatic_email_id
    join public.email_candidate_state s on s.occurrence_id = o.id
    where o.trigger = 'cancelled'
      and o.context ->> 'cancellation_id' = p_cancellation_id::text
      and (s.send_status = 'sent'
           or (e.state = 'published' and s.send_status = 'sending')
           or (e.state = 'published' and s.occurrence_status = 'pending'
               and coalesce(s.send_status, 'pending') = 'pending'
               and (not s.needs_review or s.approved_at is not null)
               and s.matched and s.emailable))
  )
$$;

-- As in 20261201000150_cancellation_email.sql, plus: one an automatic email covers is settled as superseded,
-- and handed out again if, within four days of the cancel (three, plus a day for the next daily run to
-- come round), that automatic email no longer covers it
-- (unpublished, trashed, or the person can no longer get it).
create or replace function public.claim_cancellation_emails(p_limit integer default 5)
returns table (cancellation_id uuid, to_email text, first_name text, unsubscribe_token uuid, unsubscribed boolean)
language plpgsql security definer set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('cancellation emails claim', 0));

  update public.membership_cancellations c
  set email_settled_at = null, email_superseded = false
  where c.email_superseded
    and c.cancelled_at > now() - interval '4 days'
    and not public.cancellation_email_covered(c.id);

  update public.membership_cancellations c
  set email_settled_at = now()
  where c.email_settled_at is null
    and (c.email_claimed_at is null or c.email_claimed_at < now() - interval '15 minutes')
    and ((c.email_claimed_at is not null and c.cancelled_at <= now() - interval '3 days')
         or exists (select 1 from public.people p where p.id = c.person_id and p.bounced_at is not null)
         or exists (select 1 from public.memberships m where m.person_id = c.person_id));

  update public.membership_cancellations c
  set email_settled_at = now(), email_superseded = true
  where c.email_settled_at is null
    and (c.email_claimed_at is null or c.email_claimed_at < now() - interval '15 minutes')
    and public.cancellation_email_covered(c.id);

  return query
  with due as (
    select c.id from public.membership_cancellations c
    where c.email_settled_at is null
      and (c.email_claimed_at is null or c.email_claimed_at < now() - interval '15 minutes')
    order by c.email_claimed_at nulls first, c.cancelled_at
    limit p_limit
    for update skip locked
  )
  update public.membership_cancellations c
  set email_claimed_at = now()
  from due, public.people p
  where c.id = due.id and p.id = c.person_id
  returning c.id, p.email, coalesce(p.first_name, ''), p.unsubscribe_token, p.unsubscribed_at is not null;
end;
$$;

revoke execute on function public.cancellation_email_covered(uuid) from public, anon, authenticated;
