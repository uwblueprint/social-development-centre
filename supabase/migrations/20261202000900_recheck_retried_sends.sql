-- A send whose SMTP try failed, or that the run didn't reach in time, stays 'sending' for the next run, and
-- email_deliveries() handed it out again without asking whether the person could still be emailed. Someone who
-- unsubscribed, bounced, lost the tag, cancelled or stopped matching in between still got it the next day.
--
-- Now a 'sending' row is checked again with the rules prepare_due_sends uses the first time (email_candidate_state):
-- prepare_due_sends records one that no longer qualifies as not_sent with the same reasons, and email_deliveries()
-- never hands one out, even if it's read without preparing first. Only published emails are checked: an
-- unpublished email's sends wait, and are checked when it's published again.
--
-- No data changes when it's applied; the next run does the closing. Safe to run as is on sdc-dev and production.

-- Why prepare_due_sends wouldn't send this, or null if it would. The same order as before.
create function public.email_send_reason(p_is_member boolean, p_matched boolean, p_emailable boolean, p_person_id uuid)
returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when not p_is_member then 'not_a_member'
    when not p_matched then 'no_longer_matched'
    when not p_emailable then case
      when exists (select 1 from public.people p where p.id = p_person_id and p.bounced_at is not null)
      then 'bounced' else 'unsubscribed' end
  end
$$;

-- The same for a send that already exists. No candidate row means the join no longer counts as referred (or
-- now does), which prepare_due_sends treats as not matching.
create function public.open_send_reason(p_occurrence_id uuid, p_person_id uuid)
returns text
language sql stable security definer set search_path = ''
as $$
  select case when s.occurrence_id is null then 'no_longer_matched'
              else public.email_send_reason(s.is_member, s.matched, s.emailable, s.person_id) end
  from (select 1) one
  left join public.email_candidate_state s on s.occurrence_id = p_occurrence_id and s.person_id = p_person_id
$$;

-- As in 20261111000000_automatic_emails.sql, plus the first statement, and the reason now comes from
-- email_send_reason.
create or replace function public.prepare_due_sends(p_today date default public.toronto_today())
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  occ record;
  ready integer;
begin
  update public.email_sends es
  set status = 'not_sent', not_sent_reason = r.reason, updated_at = now()
  from (
    select x.id, public.open_send_reason(x.occurrence_id, x.person_id) as reason
    from public.email_sends x
    join public.automatic_emails e on e.id = x.automatic_email_id
    where x.status = 'sending' and e.state = 'published'
  ) r
  -- Still sending: a run that overlaps this one may have just recorded it as sent.
  where es.id = r.id and es.status = 'sending' and r.reason is not null;

  for occ in
    select o.id from public.email_occurrences o
    join public.automatic_emails e on e.id = o.automatic_email_id
    where o.status = 'pending' and o.due_on <= p_today and e.state = 'published'
    order by o.due_on
    for update of o skip locked
  loop
    insert into public.email_sends (occurrence_id, automatic_email_id, person_id, due_on, status, not_sent_reason)
    select s.occurrence_id, s.automatic_email_id, s.person_id, s.due_on,
           case when r.reason is null then 'sending' else 'not_sent' end, r.reason
    from public.email_candidate_state s
    cross join lateral (
      select public.email_send_reason(s.is_member, s.matched, s.emailable, s.person_id) as reason
    ) r
    where s.occurrence_id = occ.id
      and (s.send_status is null or s.send_status = 'pending')
      and not (r.reason is null and s.needs_review and s.approved_at is null)
    on conflict (occurrence_id, person_id) do update
      set status = excluded.status, not_sent_reason = excluded.not_sent_reason, updated_at = now()
      where public.email_sends.status = 'pending';

    update public.email_occurrences set status = 'resolved', resolved_at = now()
    where id = occ.id and not exists (
      select 1 from public.email_candidate_state s
      where s.occurrence_id = occ.id and (s.send_status is null or s.send_status = 'pending')
        and s.needs_review and s.approved_at is null and s.matched and s.emailable);
  end loop;

  select count(*)::integer into ready from public.email_sends where status = 'sending';
  return ready;
end;
$$;

-- As in 20261201000100_cancellation_trigger.sql, plus the last condition.
create or replace function public.email_deliveries()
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
language sql stable security definer set search_path = ''
as $$
  select s.id, p.email, coalesce(s.subject_override, e.subject),
         case when s.subject_override is null then e.subject_doc else '{}'::jsonb end,
         coalesce(s.body_override, e.body),
         jsonb_strip_nulls(jsonb_build_object(
           'first_name', p.first_name,
           'last_name', p.last_name,
           'full_name', p.full_name,
           'email', p.email,
           'join_date', to_char(coalesce(m.joined_at, mc.joined_at) at time zone 'America/Toronto', 'FMMonth FMDD, YYYY'),
           'referrer_first_name', rr.first_name,
           'referrer_last_name', rr.last_name,
           'referrer_full_name', rr.full_name,
           'referred_first_name', coalesce(rd.first_name, ref.referred_first_name),
           'referred_last_name', coalesce(rd.last_name, ref.referred_last_name),
           'referred_full_name', coalesce(rd.full_name,
             nullif(concat_ws(' ', ref.referred_first_name, ref.referred_last_name), '')),
           'community_survey_link', si.token::text
         )),
         p.unsubscribe_token,
         -- The refer page's own test (referrer_by_token): a membership row.
         m.person_id is not null
  from public.email_sends s
  join public.automatic_emails e on e.id = s.automatic_email_id
  join public.email_occurrences o on o.id = s.occurrence_id
  join public.people p on p.id = s.person_id
  left join public.memberships m on m.person_id = p.id
  left join public.membership_cancellations mc on mc.id = (o.context ->> 'cancellation_id')::uuid
  left join public.referrals joined_by on e.trigger = 'join_referral' and joined_by.referred_id = p.id
  left join public.people rr on rr.id = joined_by.referrer_id
  left join public.referrals ref on ref.id = (o.context ->> 'referral_id')::uuid
  left join public.people rd on rd.id = ref.referred_id
  left join public.survey_invites si on si.send_id = s.id
  where s.status = 'sending' and e.state = 'published'
    and public.open_send_reason(s.occurrence_id, s.person_id) is null
  order by s.due_on, s.created_at
$$;

revoke execute on function
  public.email_send_reason(boolean, boolean, boolean, uuid),
  public.open_send_reason(uuid, uuid)
from public, anon, authenticated;
