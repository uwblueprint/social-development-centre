-- Two admins on the Tags page at once. The page said "Created …" and recoloured a tag another admin had just made,
-- and "Renamed …" for a tag another admin had just deleted.

-- For the Tags page's New tag: the new tag's id, or null when a tag with that name already exists, so the page can
-- say so instead of taking it over. create_tag, which returns the existing tag, stays for the import and People.
create function public.create_new_tag(p_name text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  tag uuid;
begin
  if not public.is_admin() then
    raise exception 'Only admins can create tags' using errcode = '42501';
  end if;
  if exists (select 1 from public.tags where lower(btrim(name)) = lower(btrim(p_name))) then
    return null;
  end if;
  insert into public.tags (name, created_by) values (btrim(p_name), public.current_person_id())
  returning id into tag;
  return tag;
exception when unique_violation then
  return null;
end;
$$;

revoke execute on function public.create_new_tag(text) from public, anon, authenticated;
grant execute on function public.create_new_tag(text) to authenticated;

-- Returns 'renamed', 'taken' (another tag has that name) or 'gone' (the tag was deleted).
create or replace function public.rename_tag(p_tag_id uuid, p_name text)
returns text
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can rename tags' using errcode = '42501';
  end if;
  update public.tags set name = btrim(p_name) where id = p_tag_id;
  if not found then
    return 'gone';
  end if;
  return 'renamed';
exception when unique_violation then
  return 'taken';
end;
$$;
