-- add_member stored whatever it was given, and add_members only looked for an @ and a dot, so an import
-- could store <name@x.org>, mailto:name@x.org or name@x.org. as someone's address. Both now ask
-- usable_email, the rule refer_friend uses plus no colon before the @. Rows already stored are not touched.

-- One plain address, already trimmed and lowercased: no spaces, separators, quotes, brackets or colon, no
-- control or invisible characters (a zero-width space pasted in from a web page),
-- a domain of letters, digits and hyphens joined by single dots, ending in letters. At most 254 characters.
create function public.usable_email(p_email text)
returns boolean
language sql immutable set search_path = ''
as $$
  select coalesce(
    char_length(p_email) <= 254
      and p_email ~ '^[^\s@,;:"<>()\[\]\\[:cntrl:]­​-‏‪-‮⁠-⁩﻿]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$',
    false)
$$;

-- As before, and returns 'invalid_email' (nothing changes) when the address isn't usable.
create or replace function public.add_member(
  p_email text,
  p_full_name text,
  p_joined_at timestamptz default null,
  p_join_emails boolean default true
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
  n := public.split_name(p_full_name);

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
      result := public.add_member(email, coalesce(item ->> 'full_name', ''), p_joined_at, p_join_emails);
    end if;
    return next;
  end loop;
end;
$$;

revoke execute on function public.usable_email(text) from public, anon, authenticated;
