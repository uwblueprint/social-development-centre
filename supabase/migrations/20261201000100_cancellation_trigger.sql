-- A cancellation trigger for automatic emails: "Starts when: a member cancels" lets admins write the email
-- that confirms someone's cancellation (Gaurav, 1 Dec 2026). Every cancel counts, whoever made it: the
-- member from their link, an admin from People, or PayPal (end_membership, 20261129000000_cancel_membership.sql).
--
-- Everything else stops at the cancel already: each send is checked again on its day, and someone without a
-- membership is recorded not_sent (not_a_member) and left out of the Outbox. This email is the one exception,
-- so it reads the other way round: it goes only to the person who cancelled, and only while they're still
-- not a member (someone who rejoins before it sends doesn't get it: no_longer_matched). Their tags stay, so
-- tag conditions work as usual, and the Joined condition and @Join date use the membership they cancelled.
--
-- Widens a check and adds a trigger; no data changes, so it's safe to run as is on sdc-dev and production.

alter table public.automatic_emails drop constraint automatic_emails_trigger_check;
alter table public.automatic_emails add constraint automatic_emails_trigger_check check (trigger in (
  'join_any', 'join_no_referral', 'join_referral', 'refers', 'referral_joins', 'tag_added', 'on_date', 'cancelled'
));

-- ---------- queueing ----------

-- One occurrence per cancel, keyed 'cancelled:<cancellation id>', so someone who cancels twice (after
-- rejoining) gets it each time.
create function public.queue_cancellation_occurrences()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.queue_occurrences(
    array['cancelled'], null, new.person_id, 'cancelled:' || new.id, new.cancelled_at,
    jsonb_build_object('cancellation_id', new.id));
  return null;
end;
$$;

create trigger queue_cancellation_occurrences
  after insert on public.membership_cancellations
  for each row execute function public.queue_cancellation_occurrences();

-- ---------- who it goes to ----------

-- automatic_email_matches: as in 20261112000000_automatic_emails_editor.sql, except where the join date comes
-- from. A cancellation email matches someone who isn't a member, using their latest cancelled membership;
-- every other email still needs a membership.
create or replace function public.automatic_email_matches(p_email_id uuid, p_person_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  with rules as (
    select
      e.trigger,
      array(select x::uuid from jsonb_array_elements_text(e.conditions -> 'only') x
            where x::uuid is distinct from e.trigger_tag_id or e.trigger <> 'tag_added') as only_ids,
      array(select x::uuid from jsonb_array_elements_text(coalesce(e.conditions -> 'require', '[]'::jsonb)) x
            where x::uuid is distinct from e.trigger_tag_id or e.trigger <> 'tag_added') as require_ids,
      array(select x::uuid from jsonb_array_elements_text(e.conditions -> 'never') x
            where x::uuid is distinct from e.trigger_tag_id or e.trigger <> 'tag_added') as never_ids,
      coalesce(e.conditions -> 'joined' ->> 'op', 'any') as op,
      (e.conditions -> 'joined' ->> 'from')::date as from_on,
      (e.conditions -> 'joined' ->> 'to')::date as to_on
    from public.automatic_emails e
    where e.id = p_email_id
  )
  select exists (
    select 1
    from rules r,
      lateral (
        select m.joined_at from public.memberships m
        where m.person_id = p_person_id and r.trigger <> 'cancelled'
        union all
        (select c.joined_at from public.membership_cancellations c
         where c.person_id = p_person_id and r.trigger = 'cancelled'
           and not exists (select 1 from public.memberships m where m.person_id = p_person_id)
         order by c.cancelled_at desc
         limit 1)
      ) m,
      lateral (select (m.joined_at at time zone 'America/Toronto')::date as joined_on) j
    where (cardinality(r.only_ids) = 0 or exists (
        select 1 from public.member_tags t where t.person_id = p_person_id and t.tag_id = any (r.only_ids)))
      and not exists (
        select 1 from unnest(r.require_ids) need
        where not exists (select 1 from public.member_tags t where t.person_id = p_person_id and t.tag_id = need))
      and not exists (
        select 1 from public.member_tags t where t.person_id = p_person_id and t.tag_id = any (r.never_ids))
      and case r.op
        when 'before' then r.from_on is null or j.joined_on < r.from_on
        when 'after' then r.from_on is null or j.joined_on > r.from_on
        when 'between' then (r.from_on is null or j.joined_on >= least(r.from_on, coalesce(r.to_on, r.from_on)))
                        and (r.to_on is null or j.joined_on <= greatest(r.to_on, coalesce(r.from_on, r.to_on)))
        else true
      end
  )
$$;

-- email_candidate_state: as in 20261121000200_send_to_unsubscribed.sql, except `is_member`, which a
-- cancellation email doesn't need (it's for people who aren't). Whether they still haven't rejoined is in
-- `matched`, through automatic_email_matches.
create or replace view public.email_candidate_state as
select
  o.id as occurrence_id,
  o.automatic_email_id,
  o.person_id,
  o.due_on,
  o.missed,
  o.status as occurrence_status,
  (e.mode = 'review' or o.missed) as needs_review,
  e.trigger = 'cancelled' or exists (select 1 from public.memberships m where m.person_id = o.person_id) as is_member,
  public.automatic_email_matches(e.id, o.person_id)
    and (e.trigger <> 'tag_added' or exists (
      select 1 from public.member_tags t where t.person_id = o.person_id and t.tag_id = e.trigger_tag_id)) as matched,
  public.can_email(o.person_id)
    or (e.send_to_unsubscribed and exists (
      select 1 from public.people p where p.id = o.person_id and p.bounced_at is null)) as emailable,
  s.id as send_id,
  s.status as send_status,
  s.approved_at,
  (s.subject_override is not null or s.body_override is not null) as edited
from public.email_occurrences o
join public.automatic_emails e on e.id = o.automatic_email_id
left join public.email_sends s on s.occurrence_id = o.id and s.person_id = o.person_id
where (e.trigger <> 'join_referral' or exists (select 1 from public.referrals r where r.referred_id = o.person_id))
  and (e.trigger <> 'join_no_referral' or not exists (select 1 from public.referrals r where r.referred_id = o.person_id));

-- ---------- personalized text ----------

-- email_field_available: as in 20261126000000_community_survey.sql, except a cancellation email can't use
-- the survey link (the survey closes for anyone who isn't a member).
create or replace function public.email_field_available(p_trigger text, p_id text)
returns boolean
language sql immutable set search_path = ''
as $$
  select case
    when p_id = 'community_survey_link' then p_trigger <> 'cancelled'
    when p_id in ('first_name', 'last_name', 'full_name', 'email', 'join_date') then true
    when p_id in ('referrer_first_name', 'referrer_last_name', 'referrer_full_name') then p_trigger = 'join_referral'
    when p_id in ('referred_first_name', 'referred_last_name', 'referred_full_name') then p_trigger in ('refers', 'referral_joins')
    else false
  end
$$;

-- email_deliveries: as in 20261128000500_email_deliveries_survey_link.sql, except @Join date, which for a
-- cancellation email is the join date of the membership they cancelled.
drop function public.email_deliveries();
create function public.email_deliveries()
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
  order by s.due_on, s.created_at
$$;

-- ---------- member page ----------

-- member_email_history: as in 20261128000300_automatic_email_date_trigger.sql, plus 'cancelled'.
create or replace view public.member_email_history with (security_invoker = true) as
  select s.id as send_id, s.person_id, e.name as email_name, s.automatic_email_id, null::uuid as one_off_email_id,
    case o.trigger when 'refers' then 'referred_someone' when 'referral_joins' then 'referral_joined'
      when 'tag_added' then 'tag_added' when 'on_date' then 'set_date' when 'cancelled' then 'cancelled'
      else 'joined' end as started_by,
    t.name as started_by_tag, o.event_at as started_at,
    case when s.status in ('sent', 'not_sent') then s.status
         when (e.mode = 'review' or o.missed) and s.approved_at is null then 'waiting_for_review'
         else 'scheduled' end as status,
    s.not_sent_reason, (s.due_on + time '10:30') at time zone 'America/Toronto' as send_at, s.sent_at,
    s.not_sent_reason = 'failed' as could_not_send,
    coalesce(s.subject_override, e.subject) as subject, s.edited_at is not null as edited
  from public.email_sends s
  join public.automatic_emails e on e.id = s.automatic_email_id
  join public.email_occurrences o on o.id = s.occurrence_id
  left join public.tags t on t.id = (o.context ->> 'tag_id')::uuid;

-- ---------- access ----------

revoke execute on function public.queue_cancellation_occurrences() from public, anon, authenticated;
revoke execute on function public.email_deliveries() from public, anon, authenticated;
