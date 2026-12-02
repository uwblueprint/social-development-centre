-- A join email with a delay ("11 months after joining") was queued only for people who joined while it was
-- published, so publishing one never reached existing members whose date was still to come. Publishing a join
-- email now also queues it for every current member, as if it had been published when they joined, when their
-- date (join date + delay) is after today: same key, event_at and due date as the join trigger, so nobody gets
-- two for one join. Members added with "Send join emails" off are left out, as at their join.
--
-- Creates a function and replaces publish_automatic_email; no data changes when it's applied. Emails already
-- published are filled in the next time they're published.

create function public.queue_member_join_occurrences(p_email_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.automatic_emails
    where id = p_email_id and state = 'published' and trigger in ('join_any', 'join_no_referral', 'join_referral')
  ) then
    return;
  end if;

  -- Someone joining while this runs is queued here or by queue_join_occurrences, never by neither.
  lock table public.memberships in share mode;

  insert into public.email_occurrences (automatic_email_id, key, trigger, person_id, event_at, context, due_on)
  select e.id, 'join:' || m.person_id || ':' || extract(epoch from m.joined_at), e.trigger, m.person_id,
         m.joined_at, '{}'::jsonb, d.due
  from public.automatic_emails e
  join public.memberships m on m.join_emails,
    lateral (select public.automatic_email_due_on(e.delay_amount, e.delay_unit, m.joined_at) as due) d
  where e.id = p_email_id
    and d.due > public.toronto_today()
  on conflict do nothing;
end;
$$;

-- publish_automatic_email: as in 20261128000300_automatic_email_date_trigger.sql, plus
-- queue_member_join_occurrences.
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
  perform public.queue_member_join_occurrences(p_id);

  return blockers;
end;
$$;

revoke execute on function public.queue_member_join_occurrences(uuid) from public, anon, authenticated;
