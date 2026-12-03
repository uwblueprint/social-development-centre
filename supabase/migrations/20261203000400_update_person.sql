-- Edit person on People: an admin changes someone's first name, last name or email (update_person), and can undo
-- their own latest save while nothing has changed since (undo_person_update). Each changed name or email leaves a
-- row in person_edits, which the person's Activity shows as "Name edited" / "Email edited".
--
-- What is kept by address rather than by person (intake_submissions, join_requests, page_visits: what
-- delete_people clears by email) moves with the person when their email changes, in the same transaction. So a
-- person's records are always under their current address, delete_people (unchanged) clears exactly those, and
-- anything filed under the old address afterwards is someone else's and is never touched by deleting this person.

-- What JavaScript's String.prototype.trim removes, so the database and the app agree on "the same name".
create function public.trim_ws(p_text text)
returns text
language sql immutable set search_path = ''
as $$
  select regexp_replace(p_text,
    '^[\t\n\v\f\r    -     　﻿]+|[\t\n\v\f\r    -     　﻿]+$',
    '', 'g')
$$;
revoke execute on function public.trim_ws(text) from public, anon, authenticated;

create table public.person_edits (
  id bigint generated always as identity primary key,
  person_id uuid not null references public.people (id) on delete cascade,
  kind text not null check (kind in ('name', 'email')),
  -- The name or the address before the edit, as Activity shows it.
  was text not null,
  by_person_id uuid references public.people (id) on delete set null,
  at timestamptz not null default now(),
  -- The rows one save made share this.
  save_id uuid not null,
  was_first_name text,
  was_last_name text,
  -- False when the edit did something Undo can't put back exactly.
  undoable boolean not null default false,
  -- An unsubscribed person's old address is put on the unsubscribe list: the suppressed_emails row this edit added
  -- or changed, and what its reason was before (null when the edit added the row).
  suppressed_hash text,
  suppressed_was text,
  -- The by-address rows this edit moved to the new address:
  -- {"intake": [submission ids], "joins": [subscription ids], "visits": [page visit ids]}.
  moved jsonb
);
create index person_edits_person on public.person_edits (person_id, id desc);
create index person_edits_save on public.person_edits (save_id);

alter table public.person_edits enable row level security;
create policy "Admins see person edits" on public.person_edits for select to authenticated
  using ((select public.is_admin()));
revoke all on public.person_edits from public, anon, authenticated;
grant select on public.person_edits to authenticated;

-- A deleted person keeps no earlier name or address.
create function public.forget_person_edits()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.person_edits where person_id = new.id;
  return new;
end;
$$;

create trigger forget_person_edits after update of deleted_at on public.people
for each row when (old.deleted_at is null and new.deleted_at is not null)
execute function public.forget_person_edits();

-- 'updated' (can be undone), 'updated_final' (can't), 'unchanged', 'changed' (the stored name or email is no
-- longer what the caller's form opened with: nothing is saved), 'not_found', 'invalid_name', 'invalid_email',
-- 'email_taken', 'admin_email_locked' (an admin's address is the one they sign in with) or 'busy' (a join of
-- theirs is completing right now). Only what changed is checked.
-- A new address: the bounce clears (trigger), the sign-in tied to the old address is unlinked, an address on the
-- unsubscribe list starts unsubscribed, someone unsubscribed stays unsubscribed with the old address remembered,
-- and what is filed under the old address moves to the new one.
-- Can't be undone: an edit that cleared a bounce, unlinked a sign-in, brought an unsubscribe, moved a join still
-- waiting on PayPal, or took an address that already had records filed under it (they are this person's now).
create function public.update_person(
  p_person_id uuid,
  p_first_name text,
  p_last_name text,
  p_email text,
  p_was_first_name text,
  p_was_last_name text,
  p_was_email text
)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := public.current_person_id();
  p public.people;
  seen_email text;
  new_first text := nullif(public.trim_ws(coalesce(p_first_name, '')), '');
  new_last text := nullif(public.trim_ws(coalesce(p_last_name, '')), '');
  new_email text := lower(public.trim_ws(coalesce(p_email, '')));
  name_changed boolean;
  email_changed boolean;
  v_save uuid := gen_random_uuid();
  v_hash text;
  v_hash_was text;
  v_final boolean := false;
  v_intake uuid[];
  v_joins uuid[];
  v_visits bigint[];
begin
  if not public.is_admin() then
    raise exception 'Only admins can edit people' using errcode = '42501';
  end if;

  select email into seen_email from public.people where id = p_person_id and deleted_at is null;
  if seen_email is null then
    return 'not_found';
  end if;
  -- The lock begin_join, complete_join and delete_people take, on the address they have and the one they get.
  perform pg_advisory_xact_lock(hashtextextended('join ' || q.e, 0))
  from (select distinct e from unnest(array[seen_email, new_email]) e order by e) q;

  select * into p from public.people where id = p_person_id and deleted_at is null for update;
  if p.id is null then
    return 'not_found';
  end if;
  if p.email <> seen_email
    or public.trim_ws(p.email) <> lower(public.trim_ws(coalesce(p_was_email, '')))
    or public.trim_ws(coalesce(p.first_name, '')) <> public.trim_ws(coalesce(p_was_first_name, ''))
    or public.trim_ws(coalesce(p.last_name, '')) <> public.trim_ws(coalesce(p_was_last_name, '')) then
    return 'changed';
  end if;

  name_changed := coalesce(new_first, '') <> public.trim_ws(coalesce(p.first_name, ''))
    or coalesce(new_last, '') <> public.trim_ws(coalesce(p.last_name, ''));
  email_changed := new_email <> public.trim_ws(p.email);
  if name_changed and (new_first is null or char_length(new_first) > 100 or coalesce(char_length(new_last), 0) > 100) then
    return 'invalid_name';
  end if;
  if email_changed then
    if exists (select 1 from public.admins a where a.person_id = p.id) then
      return 'admin_email_locked';
    end if;
    if not public.usable_email(new_email) then
      return 'invalid_email';
    end if;
    if exists (select 1 from public.people o where o.email = new_email) then
      return 'email_taken';
    end if;
    -- complete_join locks the subscription first, then reads the join request. Holding the same lock means it
    -- reads the request after the address has moved; if it is already running, the admin tries again.
    begin
      perform 1 from public.subscriptions s join public.join_requests j on j.subscription_id = s.id
      where j.email = p.email and s.status = 'pending'
      for update of s nowait;
    exception when lock_not_available then
      return 'busy';
    end;
  end if;
  if not name_changed and not email_changed then
    return 'unchanged';
  end if;

  if email_changed then
    -- Records already under the new address are this person's from now on (an address's records belong to
    -- whoever holds it), and Undo couldn't tell them from the ones that move there.
    v_final := p.bounced_at is not null or p.user_id is not null
      or exists (select 1 from public.intake_submissions s where lower(btrim(s.email)) = new_email)
      or exists (select 1 from public.join_requests j where j.email = new_email)
      or exists (select 1 from public.page_visits v where v.key_id = new_email)
      or exists (select 1 from public.survey_responses r where r.person_id is null and r.source = 'intake_form' and btrim(r.email) = new_email)
      or exists (
        select 1 from public.subscriptions s join public.join_requests j on j.subscription_id = s.id
        where j.email = p.email and s.status = 'pending'
      );
  end if;

  begin
    update public.people
    set first_name = case when name_changed then new_first else first_name end,
        last_name = case when name_changed then new_last else last_name end,
        email = case when email_changed then new_email else email end,
        user_id = case when email_changed then null else user_id end
    where id = p.id;
  exception when unique_violation then
    return 'email_taken';
  end;

  if email_changed then
    with moved as (
      update public.intake_submissions s set email = new_email where lower(btrim(s.email)) = p.email returning s.submission_id
    ) select coalesce(array_agg(submission_id), '{}') into v_intake from moved;
    with moved as (
      update public.join_requests j set email = new_email where j.email = p.email returning j.subscription_id
    ) select coalesce(array_agg(subscription_id), '{}') into v_joins from moved;
    with moved as (
      update public.page_visits v set key_id = new_email where v.key_id = p.email returning v.id
    ) select coalesce(array_agg(id), '{}') into v_visits from moved;

    -- Their old address is not to be emailed again, whatever the list said about it before (delete_people does
    -- the same). The edit keeps what the row was, for Undo: no row, or its earlier reason.
    if p.unsubscribed_at is not null then
      select reason into v_hash_was from public.suppressed_emails where email_hash = public.email_hash(p.email) for update;
      if v_hash_was is distinct from 'unsubscribed' then
        insert into public.suppressed_emails (email_hash, reason)
        values (public.email_hash(p.email), 'unsubscribed')
        on conflict (email_hash) do update set reason = 'unsubscribed'
        returning email_hash into v_hash;
      end if;
    end if;
    perform public.apply_suppression(p.id);
    v_final := v_final
      or (p.unsubscribed_at is null and exists (select 1 from public.people x where x.id = p.id and x.unsubscribed_at is not null));

    insert into public.person_edits (person_id, kind, was, by_person_id, save_id, undoable, suppressed_hash, suppressed_was, moved)
    values (p.id, 'email', p.email, me, v_save, not v_final, v_hash, case when v_hash is not null then v_hash_was end,
      jsonb_build_object('intake', to_jsonb(v_intake), 'joins', to_jsonb(v_joins), 'visits', to_jsonb(v_visits)));
  end if;
  if name_changed then
    insert into public.person_edits (person_id, kind, was, by_person_id, save_id, undoable, was_first_name, was_last_name)
    values (p.id, 'name',
      btrim(concat_ws(' ', nullif(public.trim_ws(coalesce(p.first_name, '')), ''), nullif(public.trim_ws(coalesce(p.last_name, '')), ''))),
      me, v_save, not v_final, p.first_name, p.last_name);
  end if;
  return case when v_final then 'updated_final' else 'updated' end;
end;
$$;

-- Undo of the admin's own latest Edit person save, as long as nothing has changed since: the name and email go
-- back, the records the edit moved go back to the old address, the unsubscribe list gets back what the edit
-- changed, and the edit's Activity lines go. The three values are what the caller's screen shows now.
-- 'undone', 'changed', 'not_found' or 'email_taken'.
create function public.undo_person_update(p_person_id uuid, p_first_name text, p_last_name text, p_email text)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := public.current_person_id();
  p public.people;
  seen_email text;
  v_save uuid;
  v_last bigint;
  e_email public.person_edits;
  e_name public.person_edits;
  v_intake uuid[];
  v_joins uuid[];
  v_visits bigint[];
begin
  if not public.is_admin() then
    raise exception 'Only admins can edit people' using errcode = '42501';
  end if;

  select email into seen_email from public.people where id = p_person_id and deleted_at is null;
  if seen_email is null then
    return 'not_found';
  end if;
  select save_id into v_save from public.person_edits where person_id = p_person_id order by id desc limit 1;
  if v_save is null then
    return 'changed';
  end if;
  select * into e_email from public.person_edits where save_id = v_save and kind = 'email';
  perform pg_advisory_xact_lock(hashtextextended('join ' || q.e, 0))
  from (select distinct e from unnest(array[seen_email, coalesce(e_email.was, seen_email)]) e order by e) q;

  select * into p from public.people where id = p_person_id and deleted_at is null for update;
  if p.id is null then
    return 'not_found';
  end if;
  select id into v_last from public.person_edits where person_id = p.id order by id desc limit 1;
  select * into e_email from public.person_edits where save_id = v_save and kind = 'email';
  select * into e_name from public.person_edits where save_id = v_save and kind = 'name';
  if v_last is distinct from greatest(e_email.id, e_name.id)
    or exists (
      select 1 from public.person_edits x
      where x.save_id = v_save and (x.person_id <> p.id or not x.undoable or x.by_person_id is distinct from me)
    )
    or p.email <> seen_email
    or public.trim_ws(p.email) <> lower(public.trim_ws(coalesce(p_email, '')))
    or public.trim_ws(coalesce(p.first_name, '')) <> public.trim_ws(coalesce(p_first_name, ''))
    or public.trim_ws(coalesce(p.last_name, '')) <> public.trim_ws(coalesce(p_last_name, '')) then
    return 'changed';
  end if;
  if e_email.id is not null then
    select coalesce(array_agg(x::uuid), '{}') into v_intake from jsonb_array_elements_text(e_email.moved -> 'intake') x;
    select coalesce(array_agg(x::uuid), '{}') into v_joins from jsonb_array_elements_text(e_email.moved -> 'joins') x;
    select coalesce(array_agg(x::bigint), '{}') into v_visits from jsonb_array_elements_text(e_email.moved -> 'visits') x;
    -- Anything the address has gathered since the edit stays with it: a sign-in, a bounce, an admin's rights, or
    -- a record filed under it that the edit didn't move there.
    if p.user_id is not null or p.bounced_at is not null
      or exists (select 1 from public.admins a where a.person_id = p.id)
      or exists (select 1 from public.intake_submissions s where lower(btrim(s.email)) = p.email and s.submission_id <> all (v_intake))
      or exists (select 1 from public.join_requests j where j.email = p.email and j.subscription_id <> all (v_joins))
      or exists (select 1 from public.page_visits v where v.key_id = p.email and v.id <> all (v_visits)) then
      return 'changed';
    end if;
    if exists (select 1 from public.people o where o.email = e_email.was) then
      return 'email_taken';
    end if;
  end if;

  begin
    update public.people
    set first_name = case when e_name.id is not null then e_name.was_first_name else first_name end,
        last_name = case when e_name.id is not null then e_name.was_last_name else last_name end,
        email = coalesce(e_email.was, email)
    where id = p.id;
  exception when unique_violation then
    return 'email_taken';
  end;

  if e_email.id is not null then
    update public.intake_submissions s set email = e_email.was where s.submission_id = any (v_intake) and lower(btrim(s.email)) = p.email;
    update public.join_requests j set email = e_email.was where j.subscription_id = any (v_joins) and j.email = p.email;
    update public.page_visits v set key_id = e_email.was where v.id = any (v_visits) and v.key_id = p.email;

    -- The row the edit added goes; one it changed gets its earlier reason back.
    if e_email.suppressed_hash is not null and e_email.suppressed_was is null then
      delete from public.suppressed_emails where email_hash = e_email.suppressed_hash and reason = 'unsubscribed';
    elsif e_email.suppressed_hash is not null then
      update public.suppressed_emails set reason = e_email.suppressed_was
      where email_hash = e_email.suppressed_hash and reason = 'unsubscribed';
    end if;
    -- If the address they are back on was put on the unsubscribe list meanwhile, they come back unsubscribed.
    perform public.apply_suppression(p.id);
  end if;
  delete from public.person_edits where save_id = v_save;
  return 'undone';
end;
$$;

revoke execute on function public.update_person(uuid, text, text, text, text, text, text) from public, anon;
grant execute on function public.update_person(uuid, text, text, text, text, text, text) to authenticated;
revoke execute on function public.undo_person_update(uuid, text, text, text) from public, anon;
grant execute on function public.undo_person_update(uuid, text, text, text) to authenticated;
revoke execute on function public.forget_person_edits() from public, anon, authenticated;
