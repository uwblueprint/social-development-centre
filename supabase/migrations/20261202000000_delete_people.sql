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

-- The two join functions (20261130000000_join.sql) find people by address. A tombstone's placeholder address is
-- not one anyone can join with, so this changes nothing in practice. Changed in begin_join: "and p.deleted_at is
-- null" in the already-pays check.
create or replace function public.begin_join(
  p_paypal_subscription_id text,
  p_paypal_plan_id text,
  p_tier_id uuid,
  p_first_name text,
  p_last_name text,
  p_email text,
  p_referral_id uuid default null,
  p_source text default null,
  p_visit_id uuid default null
)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_email text := lower(btrim(p_email));
  v_subscription uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('join ' || v_email, 0));
  if exists (
    select 1 from public.subscriptions s join public.people p on p.id = s.person_id
    where p.email = v_email and p.deleted_at is null and s.status in ('active', 'payment_problem', 'suspended')
  ) or (select count(*) from public.join_requests j where j.email = v_email and j.created_at > now() - interval '1 hour') >= 5 then
    return false;
  end if;

  insert into public.subscriptions (paypal_subscription_id, paypal_plan_id, tier_id)
  values (p_paypal_subscription_id, p_paypal_plan_id, p_tier_id)
  returning id into v_subscription;
  insert into public.join_requests (subscription_id, first_name, last_name, email, referral_id, signup_link_id, visit_id)
  values (
    v_subscription, btrim(p_first_name), btrim(p_last_name), v_email,
    (select r.id from public.referrals r where r.id = p_referral_id),
    (select l.id from public.signup_links l where l.slug = p_source),
    p_visit_id
  );
  return true;
end;
$$;

-- Changed in complete_join: "and deleted_at is null" where it reads back the person for the join's address.
create or replace function public.complete_join(p_paypal_subscription_id text, p_next_billing_at timestamptz default null)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  sub public.subscriptions;
  j public.join_requests;
  v_person uuid;
  v_tier_name text;
begin
  select * into sub from public.subscriptions where paypal_subscription_id = p_paypal_subscription_id for update;
  if sub.id is null then
    return 'unknown';
  end if;
  if sub.status <> 'pending' then
    return 'done';
  end if;

  select * into j from public.join_requests where subscription_id = sub.id;
  if j.subscription_id is not null then
    perform pg_advisory_xact_lock(hashtextextended('join ' || j.email, 0));
    insert into public.people (email, first_name, last_name) values (j.email, j.first_name, j.last_name)
    on conflict (email) do nothing;
    select id into v_person from public.people where email = j.email and deleted_at is null;

    if exists (
      select 1 from public.subscriptions s
      where s.person_id = v_person and s.id <> sub.id and s.status in ('pending', 'active', 'payment_problem', 'suspended', 'cancelling')
    ) then
      update public.subscriptions set status = 'cancelled', cancelled_at = now(), updated_at = now() where id = sub.id;
      return 'duplicate';
    end if;
  end if;

  update public.subscriptions
  set person_id = coalesce(v_person, person_id), status = 'active', next_billing_at = p_next_billing_at, updated_at = now()
  where id = sub.id;
  if v_person is null then
    return 'joined';
  end if;

  -- A payment can arrive before the subscription goes active; it was saved without a person.
  update public.payments set person_id = v_person where subscription_id = sub.id and person_id is null;

  select name into v_tier_name from public.tiers where id = sub.tier_id;
  insert into public.memberships (person_id, tier_id, tier_chosen_at) values (v_person, sub.tier_id, now())
  on conflict (person_id) do update set tier_id = excluded.tier_id, tier_chosen_at = excluded.tier_chosen_at;
  insert into public.member_events (person_id, kind, at, tier_id, tier_name)
  values (v_person, 'tier_chosen', now(), sub.tier_id, v_tier_name);
  perform public.apply_suppression(v_person);

  if j.signup_link_id is not null then
    insert into public.signup_link_events (link_id, kind, visit_id, person_id)
    values (j.signup_link_id, 'join', coalesce(j.visit_id, gen_random_uuid()), v_person)
    on conflict do nothing;
  end if;
  return 'joined';
end;
$$;

revoke execute on function public.delete_people(uuid[]) from public, anon, authenticated;
revoke execute on function public.add_member(text, text, timestamptz, boolean) from public, anon, authenticated;
grant execute on function public.delete_people(uuid[]) to authenticated;
grant execute on function public.add_member(text, text, timestamptz, boolean) to authenticated;
