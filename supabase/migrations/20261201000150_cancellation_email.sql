-- "Your membership is cancelled": the email a member gets once each time their membership ends
-- (docs/backend/system-emails.md, section 4). Every cancellation is already a membership_cancellations
-- row, written once by end_membership() however the cancel came in (the cancel link, an admin, PayPal),
-- so the row is what the sender works from.

alter table public.membership_cancellations
  add column email_claimed_at timestamptz,
  add column email_settled_at timestamptz;

-- Cancellations from before this email existed get none.
update public.membership_cancellations set email_settled_at = now();

create index membership_cancellations_email_due on public.membership_cancellations (cancelled_at)
  where email_settled_at is null;

-- Cancellation emails to send now. Claiming one keeps other runs off it for 15 minutes; the sender then
-- calls mark_cancellation_email_sent. One that failed, or whose run died, is handed out again after that,
-- behind any that haven't been tried. Settled without sending: an address that bounces, someone who is a
-- member again (re-added, or rejoined before it went), and one that was tried and still hasn't gone after
-- three days. One never tried (a bulk cancel's backlog) keeps waiting its turn.
-- It goes to people who unsubscribed too: it's about their money.
create function public.claim_cancellation_emails(p_limit integer default 5)
returns table (cancellation_id uuid, to_email text, first_name text, unsubscribe_token uuid, unsubscribed boolean)
language plpgsql security definer set search_path = ''
as $$
begin
  -- One claim at a time: two settling the same rows in different orders could deadlock.
  perform pg_advisory_xact_lock(hashtextextended('cancellation emails claim', 0));

  update public.membership_cancellations c
  set email_settled_at = now()
  where c.email_settled_at is null
    and (c.email_claimed_at is null or c.email_claimed_at < now() - interval '15 minutes')
    and ((c.email_claimed_at is not null and c.cancelled_at <= now() - interval '3 days')
         or exists (select 1 from public.people p where p.id = c.person_id and p.bounced_at is not null)
         or exists (select 1 from public.memberships m where m.person_id = c.person_id));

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

create function public.mark_cancellation_email_sent(p_cancellation_id uuid)
returns void
language sql security definer set search_path = ''
as $$
  update public.membership_cancellations set email_settled_at = now()
  where id = p_cancellation_id and email_settled_at is null
$$;

revoke execute on function public.claim_cancellation_emails(integer), public.mark_cancellation_email_sent(uuid)
from public, anon, authenticated;
grant execute on function public.claim_cancellation_emails(integer), public.mark_cancellation_email_sent(uuid) to service_role;
