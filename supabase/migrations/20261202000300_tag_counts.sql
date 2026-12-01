-- Tags page: people per tag in one read, and delete_tag no longer refuses a draft for a condition
-- the admin removed. Adds one function and replaces one; no data changes, so it's safe to run as is.

-- ---------- people per tag ----------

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

-- ---------- delete_tag ----------

-- Refuses ('in_use') while a draft or published email starts from the tag or lists it in its
-- conditions. A draft's list only counts while its kind is in conditions.rows (the admin removed the
-- condition otherwise). A published email's lists always count: automatic_email_matches() reads them
-- whatever rows says, so dropping the tag would change who a live email goes to.
-- Every email left (drafts' removed conditions, trash) loses the tag from its lists.
create or replace function public.delete_tag(p_tag_id uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  t text := p_tag_id::text;
begin
  if not public.is_admin() then
    raise exception 'Only admins can delete tags' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.automatic_emails
    where state <> 'trash'
      and (trigger_tag_id = p_tag_id
           or (conditions -> 'only' ? t and (state = 'published' or conditions -> 'rows' ? 'only'))
           or (conditions -> 'never' ? t and (state = 'published' or conditions -> 'rows' ? 'never'))
           or (conditions -> 'require' ? t and (state = 'published' or conditions -> 'rows' ? 'require')))
  ) then
    return 'in_use';
  end if;

  update public.automatic_emails set conditions = conditions
    || jsonb_build_object('only', coalesce((select jsonb_agg(x) from jsonb_array_elements_text(conditions -> 'only') x where x <> t), '[]'::jsonb))
    || jsonb_build_object('never', coalesce((select jsonb_agg(x) from jsonb_array_elements_text(conditions -> 'never') x where x <> t), '[]'::jsonb))
    || jsonb_build_object('require', coalesce((select jsonb_agg(x) from jsonb_array_elements_text(coalesce(conditions -> 'require', '[]'::jsonb)) x where x <> t), '[]'::jsonb))
  where conditions -> 'only' ? t or conditions -> 'never' ? t or conditions -> 'require' ? t;

  -- Through untag_members, so each removal is logged and re-checked.
  perform public.untag_members(p_tag_id, array(select person_id from public.member_tags where tag_id = p_tag_id));
  delete from public.tags where id = p_tag_id;
  return 'deleted';
end;
$$;
