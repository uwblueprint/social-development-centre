-- Survey emails keep their link now that sent emails also carry the refer link.
--
-- 20261126000000_community_survey.sql recreated `email_deliveries()` with `community_survey_link` (the
-- survey_invites join). 20261127000100_footer_refer_link.sql (#99, from main) recreated it again with
-- `can_refer`, but was written before the survey existed, so it dropped the survey link: every survey
-- email would be held. This recreates it with both. No table changes.
--
-- Production: if 20261127000100 is already applied and 20261126000000 is not, `supabase db push` needs
-- `--include-all` to apply the older survey migration; this one runs after both either way.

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
           'join_date', to_char(m.joined_at at time zone 'America/Toronto', 'FMMonth FMDD, YYYY'),
           'referrer_first_name', rr.first_name,
           'referrer_last_name', rr.last_name,
           'referrer_full_name', rr.full_name,
           'referred_first_name', coalesce(rd.first_name, ref.referred_first_name),
           'referred_last_name', coalesce(rd.last_name, ref.referred_last_name),
           'referred_full_name', coalesce(rd.full_name,
             nullif(concat_ws(' ', ref.referred_first_name, ref.referred_last_name), '')),
           -- Kept from 20261126000000_community_survey.sql: without it every survey email is held.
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
  left join public.referrals joined_by on e.trigger = 'join_referral' and joined_by.referred_id = p.id
  left join public.people rr on rr.id = joined_by.referrer_id
  left join public.referrals ref on ref.id = (o.context ->> 'referral_id')::uuid
  left join public.people rd on rd.id = ref.referred_id
  left join public.survey_invites si on si.send_id = s.id
  where s.status = 'sending' and e.state = 'published'
  order by s.due_on, s.created_at
$$;

revoke execute on function public.email_deliveries() from public, anon, authenticated;
