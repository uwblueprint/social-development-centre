-- The order an admin drags a person's tags into. Null until someone orders them: unordered tags come after the
-- ordered ones, oldest first, which is the order People showed before.
alter table public.member_tags add column position integer;

-- Puts the person's tags in the order given. Ids that aren't a tag of theirs are skipped; a tag of theirs that
-- isn't listed (added by someone else a moment ago) goes after the listed ones. 'updated' or 'not_found'.
create function public.set_member_tag_order(p_person_id uuid, p_tag_ids uuid[])
returns text
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can order tags' using errcode = '42501';
  end if;
  if coalesce(cardinality(p_tag_ids), 0) > 500 then
    raise exception 'At most 500 tags' using errcode = '22023';
  end if;
  if not exists (select 1 from public.people where id = p_person_id and deleted_at is null) then
    return 'not_found';
  end if;

  update public.member_tags mt
  set position = o.position
  from (
    select mt2.tag_id, (select min(l.ord)::integer from unnest(p_tag_ids) with ordinality l(tag_id, ord) where l.tag_id = mt2.tag_id) as position
    from public.member_tags mt2 where mt2.person_id = p_person_id
  ) o
  where mt.person_id = p_person_id and mt.tag_id = o.tag_id and mt.position is distinct from o.position;
  return 'updated';
end;
$$;

revoke execute on function public.set_member_tag_order(uuid, uuid[]) from public, anon;
grant execute on function public.set_member_tag_order(uuid, uuid[]) to authenticated;
