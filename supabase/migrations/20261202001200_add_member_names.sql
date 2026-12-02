-- Add person and the spreadsheet import collect a first and a last name, then sent them joined as one name,
-- which add_member split again at the first space: "Mary Ann" / "Smith" was saved as "Mary" / "Ann Smith".
-- add_member now also takes the two names apart, and add_members passes on first_name and last_name when a
-- row has them. A caller that gives only a full name (the paste box, Invite) is split as before.

drop function public.add_member(text, text, timestamptz, boolean);

create function public.add_member(
  p_email text,
  p_full_name text,
  p_joined_at timestamptz default null,
  p_join_emails boolean default true,
  p_first_name text default null,
  p_last_name text default null
)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  member_id uuid;
  n record;
begin
  if not public.is_admin() then
    raise exception 'Only admins can add members' using errcode = '42501';
  end if;
  if not public.usable_email(lower(btrim(p_email))) then
    return 'invalid_email';
  end if;
  -- Names given apart are kept as given: "Mary Ann" / "Smith" isn't split again at the first space.
  if p_first_name is not null or p_last_name is not null then
    select nullif(btrim(p_first_name), '') as first_name, nullif(btrim(p_last_name), '') as last_name into n;
  else
    n := public.split_name(p_full_name);
  end if;

  insert into public.people (email, first_name, last_name)
  values (lower(btrim(p_email)), n.first_name, n.last_name)
  on conflict (email) do update set
    first_name = case when public.people.full_name is null then excluded.first_name else public.people.first_name end,
    last_name = case when public.people.full_name is null then excluded.last_name else public.people.last_name end
  returning id into member_id;

  insert into public.memberships (person_id, joined_at, join_emails)
  values (member_id, coalesce(p_joined_at, now()), p_join_emails)
  on conflict (person_id) do nothing;
  if not found then
    return 'already_member';
  end if;

  -- An address someone unsubscribed before they were on our list starts out unsubscribed.
  perform public.apply_suppression(member_id);
  return 'added';
end;
$$;

-- A new function starts executable by everyone; the one it replaces was admins' only (20261021021938).
revoke execute on function public.add_member(text, text, timestamptz, boolean, text, text) from public, anon;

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
    if not public.usable_email(email) then
      result := 'invalid_email';
    else
      result := public.add_member(email, coalesce(item ->> 'full_name', ''), p_joined_at, p_join_emails,
                                  item ->> 'first_name', item ->> 'last_name');
    end if;
    return next;
  end loop;
end;
$$;
