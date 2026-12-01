-- Delete from People deletes the person: their tags, notes, activity, emails, survey answers and membership go,
-- and their people row becomes a tombstone (no name, a placeholder address, deleted_at set). The row itself stays
-- because payments and subscriptions keep pointing at it: payments happened, so they stay in Payments, "from a
-- deleted person", and totals don't move.

alter table public.people add column deleted_at timestamptz;

-- A people row is never hard-deleted. If one ever were, these two would have turned its payments into
-- "Not linked" (they were on delete set null); now the delete is refused instead.
alter table public.payments
  drop constraint payments_person_id_fkey,
  add constraint payments_person_id_fkey foreign key (person_id) references public.people (id) on delete restrict;
alter table public.subscriptions
  drop constraint subscriptions_person_id_fkey,
  add constraint subscriptions_person_id_fkey foreign key (person_id) references public.people (id) on delete restrict;

-- Deletes up to 200 people in one transaction and returns how many. Skipped and not counted: admins (remove them
-- as an admin first), the caller, anyone already deleted, ids that aren't people. The app stops any PayPal
-- subscription first.
create function public.delete_people(p_person_ids uuid[])
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := public.current_person_id();
  ids uuid[];
  emails text[];
begin
  if not public.is_admin() then
    raise exception 'Only admins can delete people' using errcode = '42501';
  end if;
  if coalesce(cardinality(p_person_ids), 0) > 200 then
    raise exception 'At most 200 people at a time' using errcode = '22023';
  end if;

  select coalesce(array_agg(x.id), '{}'), coalesce(array_agg(x.email), '{}') into ids, emails
  from (
    select p.id, p.email from public.people p
    where p.id = any (p_person_ids)
      and p.deleted_at is null
      and p.id is distinct from me
      and not exists (select 1 from public.admins a where a.person_id = p.id)
    order by p.id
    for update of p
  ) x;
  if cardinality(ids) = 0 then
    return 0;
  end if;

  -- Someone who unsubscribed stays unsubscribed if their address is ever added again.
  insert into public.suppressed_emails (email_hash, reason)
  select public.email_hash(p.email), 'unsubscribed'
  from public.people p
  where p.id = any (ids) and p.unsubscribed_at is not null
  on conflict (email_hash) do update set reason = 'unsubscribed';

  -- What is kept by address rather than by person. Deleting an intake submission also deletes the survey
  -- response made from it.
  delete from public.intake_submissions where lower(btrim(email)) = any (emails);
  delete from public.join_requests where email = any (emails);
  delete from public.page_visits where key_id = any (emails);

  -- The referrals they made go. One where they were the friend stays with the member who made it, without them.
  delete from public.referrals where referrer_id = any (ids);
  update public.referrals
  set referred_id = null, referred_first_name = null, referred_last_name = null
  where referred_id = any (ids);

  -- The tombstone. A new token, so the links in emails they already have stop working. This runs before the
  -- deletes below because clearing an unsubscribe or a bounce writes a subscription_events row.
  update public.people
  set first_name = null,
      last_name = null,
      email = 'deleted+' || id || '@invalid',
      user_id = null,
      unsubscribed_at = null,
      unsubscribe_reason = null,
      bounced_at = null,
      bounce_detail = null,
      unsubscribe_token = gen_random_uuid(),
      deleted_at = now()
  where id = any (ids);

  delete from public.member_notes where person_id = any (ids);
  delete from public.member_tags where person_id = any (ids);
  delete from public.tag_events where person_id = any (ids);
  delete from public.member_events where person_id = any (ids);
  delete from public.subscription_events where person_id = any (ids);
  delete from public.email_sends where person_id = any (ids);
  delete from public.email_occurrences where person_id = any (ids);
  delete from public.memberships where person_id = any (ids);
  delete from public.membership_cancellations where person_id = any (ids);
  delete from public.survey_responses where person_id = any (ids);
  delete from public.survey_invites where person_id = any (ids);

  -- Notifications carry a copy of the name (and, for a cancel, the reason they gave).
  update public.admin_notifications
  set data = jsonb_set(data - 'reason', '{person,name}', to_jsonb('Deleted person'::text))
  where data -> 'person' ->> 'id' = any (ids::text[]);
  update public.admin_notifications
  set data = jsonb_set(data, '{referrer,name}', to_jsonb('Deleted person'::text))
  where data -> 'referrer' ->> 'id' = any (ids::text[]);

  return cardinality(ids);
end;
$$;

-- A late PayPal event for a deleted person (a refund, say) still notifies, without the placeholder address.
-- Changed: the name is 'Deleted person' when deleted_at is set.
create or replace function public.notification_person(p_person_id uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('id', p.id, 'name',
    case when p.deleted_at is not null then 'Deleted person' else coalesce(nullif(btrim(p.full_name), ''), p.email) end)
  from public.people p where p.id = p_person_id
$$;

-- add_member now also says who the person is and whether this call created them, so undoing an add only
-- deletes a person the add made. Otherwise as before (20261021021938_one_membership.sql).
drop function public.add_member(text, text, timestamptz, boolean);
create function public.add_member(
  p_email text,
  p_full_name text,
  p_joined_at timestamptz default null,
  p_join_emails boolean default true
)
returns table (result text, person_id uuid, created boolean)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  member_id uuid;
  is_new boolean;
  n record;
begin
  if not public.is_admin() then
    raise exception 'Only admins can add members' using errcode = '42501';
  end if;
  n := public.split_name(p_full_name);

  -- xmax is 0 only on a row this statement inserted.
  insert into public.people (email, first_name, last_name)
  values (lower(btrim(p_email)), n.first_name, n.last_name)
  on conflict (email) do update set
    first_name = case when public.people.full_name is null then excluded.first_name else public.people.first_name end,
    last_name = case when public.people.full_name is null then excluded.last_name else public.people.last_name end
  returning id, xmax = 0 into member_id, is_new;
  person_id := member_id;
  created := is_new;

  insert into public.memberships (person_id, joined_at, join_emails)
  values (member_id, coalesce(p_joined_at, now()), p_join_emails)
  on conflict (person_id) do nothing;
  if not found then
    result := 'already_member';
    return next;
    return;
  end if;

  -- An address someone unsubscribed before they were on our list starts out unsubscribed.
  perform public.apply_suppression(member_id);
  result := 'added';
  return next;
end;
$$;

-- Changed: reads add_member's result from its row.
create or replace function public.add_members(
  p_members jsonb,
  p_joined_at timestamptz default null,
  p_join_emails boolean default true
)
returns table (email text, result text)
language plpgsql security definer set search_path = ''
as $$
declare
  item jsonb;
begin
  if not public.is_admin() then
    raise exception 'Only admins can add members' using errcode = '42501';
  end if;

  for item in select value from jsonb_array_elements(p_members) loop
    email := lower(btrim(coalesce(item ->> 'email', '')));
    if email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
      result := 'invalid_email';
    else
      select a.result into result
      from public.add_member(email, coalesce(item ->> 'full_name', ''), p_joined_at, p_join_emails) a;
    end if;
    return next;
  end loop;
end;
$$;

-- A screen left open from before a delete can still send the deleted person's id. Changed in the next two:
-- "and deleted_at is null", so a tombstone is never tagged or unsubscribed.
create or replace function public.tag_members(p_tag_id uuid, p_person_ids uuid[])
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := public.current_person_id();
  changed uuid[];
  person uuid;
begin
  if not public.is_admin() then
    raise exception 'Only admins can tag members' using errcode = '42501';
  end if;

  with added as (
    insert into public.member_tags (person_id, tag_id, added_by)
    select p.id, p_tag_id, me from public.people p where p.id = any (p_person_ids) and p.deleted_at is null
    on conflict do nothing
    returning person_id
  )
  select coalesce(array_agg(person_id), '{}') into changed from added;

  insert into public.tag_events (person_id, tag_id, tag_name, kind, by_person_id)
  select c, t.id, t.name, 'added', me from unnest(changed) c, public.tags t where t.id = p_tag_id;

  foreach person in array changed loop
    perform public.recheck_member(person);
  end loop;
  return cardinality(changed);
end;
$$;

create or replace function public.unsubscribe_member(p_person_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can unsubscribe members' using errcode = '42501';
  end if;
  update public.people set unsubscribed_at = now(), unsubscribe_reason = 'admin'
  where id = p_person_id and unsubscribed_at is null and deleted_at is null;
end;
$$;

revoke execute on function public.delete_people(uuid[]) from public, anon, authenticated;
revoke execute on function public.add_member(text, text, timestamptz, boolean) from public, anon, authenticated;
grant execute on function public.delete_people(uuid[]) to authenticated;
grant execute on function public.add_member(text, text, timestamptz, boolean) to authenticated;
