-- A date trigger for automatic emails: "Starts when: a set date" sends once, on the date the admin
-- picks, to every member who matches the email's conditions on that day (Gaurav, 27 Nov 2026). It
-- doesn't repeat; there are still no recurring emails (PM, 9 Nov 2026).
--
-- It fits the occurrence model as is: an occurrence per member, due on send_on, keyed
-- 'date:<person>'. Publishing queues one for every member, and anyone who joins before the date gets
-- one when they join. Conditions are still checked live, so who matches on the day is who gets it.
--
-- Adds a nullable column and widens a check, so it's safe to run as is on sdc-dev and production.

alter table public.automatic_emails
  add column send_on date;

alter table public.automatic_emails drop constraint automatic_emails_trigger_check;
alter table public.automatic_emails add constraint automatic_emails_trigger_check check (trigger in (
  'join_any', 'join_no_referral', 'join_referral', 'refers', 'referral_joins', 'tag_added', 'on_date'
));

-- ---------- queueing ----------

-- Queues this date email for these members (all of them when p_person_id is null). Skips a date
-- that has passed, as queue_occurrences skips overdue events.
create function public.queue_date_occurrences(p_email_id uuid, p_person_id uuid)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.email_occurrences (automatic_email_id, key, trigger, person_id, event_at, due_on)
  select e.id, 'date:' || m.person_id, e.trigger, m.person_id, now(), e.send_on
  from public.automatic_emails e
  join public.memberships m on p_person_id is null or m.person_id = p_person_id
  where e.id = p_email_id
    and e.state = 'published'
    and e.trigger = 'on_date'
    and e.send_on >= public.toronto_today()
  on conflict (automatic_email_id, key) do nothing
$$;

-- As in 20261111000000_automatic_emails.sql, plus: a new member is queued for every published date
-- email still to come. "Send join emails" is about join emails, so it doesn't stop these.
create or replace function public.queue_join_occurrences()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  date_email uuid;
begin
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

-- ---------- lifecycle ----------

-- save_automatic_email: as in 20261121000200_send_to_unsubscribed.sql, plus 'send_on'.
create or replace function public.save_automatic_email(p_id uuid, p_patch jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  unknown text;
begin
  if not public.is_admin() then
    raise exception 'Only admins can edit automatic emails' using errcode = '42501';
  end if;
  select k into unknown from jsonb_object_keys(p_patch) k
  where k not in ('name', 'description', 'trigger', 'trigger_tag_id', 'delay_amount', 'delay_unit', 'send_on', 'conditions',
                  'mode', 'send_to_unsubscribed', 'alert_enabled', 'alert_to', 'alert_when', 'subject', 'subject_doc', 'body')
  limit 1;
  if unknown is not null then
    raise exception 'Unknown field %', unknown using errcode = '22023';
  end if;
  if p_patch ? 'conditions' then
    perform public.validate_conditions(p_patch -> 'conditions');
  end if;

  update public.automatic_emails set
    name = case when p_patch ? 'name' then replace(coalesce(p_patch ->> 'name', ''), E'\n', ' ') else name end,
    description = case when p_patch ? 'description' then replace(coalesce(p_patch ->> 'description', ''), E'\n', ' ') else description end,
    trigger = case when p_patch ? 'trigger' then p_patch ->> 'trigger' else trigger end,
    trigger_tag_id = case when p_patch ? 'trigger_tag_id' then (p_patch ->> 'trigger_tag_id')::uuid else trigger_tag_id end,
    delay_amount = case when p_patch ? 'delay_amount' then (p_patch ->> 'delay_amount')::integer else delay_amount end,
    delay_unit = case when p_patch ? 'delay_unit' then p_patch ->> 'delay_unit' else delay_unit end,
    send_on = case when p_patch ? 'send_on' then (p_patch ->> 'send_on')::date else send_on end,
    conditions = case when p_patch ? 'conditions' then p_patch -> 'conditions' else conditions end,
    mode = case when p_patch ? 'mode' then p_patch ->> 'mode' else mode end,
    send_to_unsubscribed = case when p_patch ? 'send_to_unsubscribed' then coalesce((p_patch ->> 'send_to_unsubscribed')::boolean, false) else send_to_unsubscribed end,
    alert_enabled = case when p_patch ? 'alert_enabled' then (p_patch ->> 'alert_enabled')::boolean else alert_enabled end,
    alert_to = case when p_patch ? 'alert_to' then p_patch ->> 'alert_to' else alert_to end,
    alert_when = case when p_patch ? 'alert_when' then p_patch ->> 'alert_when' else alert_when end,
    subject = case when p_patch ? 'subject' then coalesce(p_patch ->> 'subject', '') else subject end,
    subject_doc = case when p_patch ? 'subject_doc' then coalesce(p_patch -> 'subject_doc', '{}'::jsonb) else subject_doc end,
    body = case when p_patch ? 'body' then coalesce(p_patch -> 'body', '{}'::jsonb) else body end,
    updated_at = now()
  where id = p_id and state = 'draft';
  if not found then
    raise exception 'Only drafts can be edited' using errcode = '55000';
  end if;
end;
$$;

-- duplicate_automatic_email: as in 20261121000200_send_to_unsubscribed.sql; the copy keeps the date.
create or replace function public.duplicate_automatic_email(p_id uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  new_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Only admins can duplicate automatic emails' using errcode = '42501';
  end if;
  insert into public.automatic_emails (
    name, description, trigger, trigger_tag_id, delay_amount, delay_unit, send_on, conditions, mode, send_to_unsubscribed,
    alert_enabled, alert_to, alert_when, subject, subject_doc, body, created_by
  )
  select left('Copy of ' || name, 200), description, trigger, trigger_tag_id, delay_amount, delay_unit, send_on, conditions,
         mode, send_to_unsubscribed, alert_enabled, alert_to, alert_when, subject, subject_doc, body, public.current_person_id()
  from public.automatic_emails where id = p_id
  returning id into new_id;
  if new_id is null then
    raise exception 'No automatic email %', p_id using errcode = 'P0002';
  end if;
  return new_id;
end;
$$;

-- publish_automatic_email: as in 20261112000000_automatic_emails_editor.sql, plus the date trigger.
-- It needs a date that hasn't passed. Publishing queues it for every member (on conflict, members
-- already queued keep their row), and paused ones take the current date.
create or replace function public.publish_automatic_email(p_id uuid)
returns text[]
language plpgsql security definer set search_path = ''
as $$
declare
  e public.automatic_emails;
  blockers text[] := '{}';
  today date := public.toronto_today();
begin
  if not public.is_admin() then
    raise exception 'Only admins can publish automatic emails' using errcode = '42501';
  end if;
  select * into e from public.automatic_emails where id = p_id for update;
  if not found or e.state <> 'draft' then
    raise exception 'Only drafts can be published' using errcode = '55000';
  end if;

  if btrim(e.name) = '' then blockers := blockers || 'add a name'::text; end if;
  if e.trigger = 'tag_added' and e.trigger_tag_id is null then blockers := blockers || 'pick a tag'::text; end if;
  if e.trigger = 'on_date' and e.send_on is null then blockers := blockers || 'pick a date'::text; end if;
  if e.trigger = 'on_date' and e.send_on < today then blockers := blockers || 'pick a date that hasn''t passed'::text; end if;
  if btrim(e.subject) = '' then blockers := blockers || 'add a subject'::text; end if;
  if public.email_doc_is_empty(e.body) then blockers := blockers || 'write the message'::text; end if;
  if exists (
    select 1 from public.email_personalized_ids(e.subject_doc) id where not public.email_field_available(e.trigger, id)
    union all
    select 1 from public.email_personalized_ids(e.body) id where not public.email_field_available(e.trigger, id)
  ) then
    blockers := blockers || 'remove the personalized text this email can''t fill'::text;
  end if;
  if e.mode = 'review' and e.alert_enabled and coalesce(btrim(e.alert_to), '') !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
    blockers := blockers || 'fix the alert email'::text;
  end if;
  if cardinality(blockers) > 0 then
    return blockers;
  end if;

  update public.automatic_emails
  set state = 'published', published_at = now(), updated_at = now()
  where id = p_id;

  -- Paused occurrences from a trigger (or tag) the email no longer uses don't apply any more.
  update public.email_occurrences o set status = 'cancelled'
  where o.automatic_email_id = p_id and o.status = 'paused'
    and (o.trigger <> e.trigger
         or (e.trigger = 'tag_added' and o.context ->> 'tag_id' is distinct from e.trigger_tag_id::text));

  update public.email_occurrences o set
    due_on = greatest(d.due, today),
    missed = d.due < today,
    status = 'pending'
  from (
    select id, case when e.trigger = 'on_date' then e.send_on
                    else public.automatic_email_due_on(e.delay_amount, e.delay_unit, event_at) end as due
    from public.email_occurrences
    where automatic_email_id = p_id and status = 'paused'
  ) d
  where o.id = d.id;

  perform public.queue_date_occurrences(p_id, null);

  return blockers;
end;
$$;

-- ---------- member page ----------

-- member_email_history: as in 20261111000000_automatic_emails.sql, except a date email reads as
-- started by 'set_date', not 'joined'.
create or replace view public.member_email_history with (security_invoker = true) as
  select s.id as send_id, s.person_id, e.name as email_name, s.automatic_email_id, null::uuid as one_off_email_id,
    case o.trigger when 'refers' then 'referred_someone' when 'referral_joins' then 'referral_joined'
      when 'tag_added' then 'tag_added' when 'on_date' then 'set_date' else 'joined' end as started_by,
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

revoke execute on function public.queue_date_occurrences(uuid, uuid) from public, anon, authenticated;
