-- Tags page: people per tag in one read. Adds one function; no data changes.

-- How many current members have each tag. Tags nobody has aren't returned.
create function public.tag_people_counts()
returns table (tag_id uuid, people integer)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can count people by tag' using errcode = '42501';
  end if;
  return query
    select mt.tag_id, count(distinct mt.person_id)::integer
    from public.member_tags mt
    join public.memberships m on m.person_id = mt.person_id
    group by mt.tag_id;
end;
$$;

revoke execute on function public.tag_people_counts() from public, anon, authenticated;
grant execute on function public.tag_people_counts() to authenticated;
