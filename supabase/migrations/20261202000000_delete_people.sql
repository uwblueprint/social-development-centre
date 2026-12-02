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
-- as an admin first), the caller, anyone already deleted, ids that aren't people, and anyone PayPal is still
-- charging (a subscription of theirs that isn't cancelled). The app stops any PayPal subscription first, which
-- leaves it cancelled (end_paid_membership).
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

  -- The lock begin_join and complete_join take, so a join finishing at this moment is either seen below
  -- (the person is paying: skipped) or waits and makes a new person.
  perform pg_advisory_xact_lock(hashtextextended('join ' || q.email, 0))
  from (select p.email from public.people p where p.id = any (p_person_ids) and p.deleted_at is null order by p.email) q;

  select coalesce(array_agg(x.id), '{}'), coalesce(array_agg(x.email), '{}') into ids, emails
  from (
    select p.id, p.email from public.people p
    where p.id = any (p_person_ids)
      and p.deleted_at is null
      and p.id is distinct from me
      and not exists (select 1 from public.admins a where a.person_id = p.id)
      and not exists (
        select 1 from public.subscriptions s
        where s.person_id = p.id and s.status in ('pending', 'active', 'payment_problem', 'suspended', 'cancelling')
      )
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
  -- response made from it. A join still waiting on PayPal is kept: if they approve it there they are charged,
  -- and complete_join needs the request to make them a member (as a new person).
  delete from public.intake_submissions where lower(btrim(email)) = any (emails);
  delete from public.join_requests j
  where j.email = any (emails)
    and not exists (select 1 from public.subscriptions s where s.id = j.subscription_id and s.status = 'pending');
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

-- A screen left open from before a delete can still send the deleted person's id. Changed in the next four:
-- "deleted_at is null", so a tombstone is never tagged, unsubscribed, given a note or made a referrer.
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

-- Null, and no note, for a deleted person.
create or replace function public.add_note(p_person_id uuid, p_body text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  note uuid;
begin
  if not public.is_admin() then
    raise exception 'Only admins can add notes' using errcode = '42501';
  end if;
  insert into public.member_notes (person_id, body, created_by)
  select p_person_id, btrim(p_body), public.current_person_id()
  where not exists (select 1 from public.people p where p.id = p_person_id and p.deleted_at is not null)
  returning id into note;
  return note;
end;
$$;

-- Null, and no referral, for a deleted referrer.
create or replace function public.add_referral(p_referrer_id uuid, p_email text, p_full_name text default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  n record;
  referral uuid;
begin
  if not public.is_admin() then
    raise exception 'Only admins can record referrals' using errcode = '42501';
  end if;
  n := public.split_name(p_full_name);

  insert into public.referrals (referrer_id, referred_email, referred_first_name, referred_last_name)
  select p_referrer_id, lower(btrim(p_email)), n.first_name, n.last_name
  where not exists (select 1 from public.people p where p.id = p_referrer_id and p.deleted_at is not null)
  on conflict (referrer_id, referred_email) do nothing
  returning id into referral;
  return referral;
end;
$$;

revoke execute on function public.delete_people(uuid[]) from public, anon, authenticated;
grant execute on function public.delete_people(uuid[]) to authenticated;
