-- Publishing with two tiers' names swapped (or rotated) failed with name_taken: update_tier hit the unique
-- name index mid-way. Kept tiers whose name changes now take their id as a name first, inside the same
-- transaction; update_tier then gives each its final name. As 20261202000800 otherwise.
create or replace function public.publish_join_page(p_content jsonb, p_tiers jsonb default null, p_version text default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  clean jsonb;
  tier jsonb;
  result text;
  tier_id uuid;
  published timestamptz := now();
begin
  if not public.is_admin() then
    raise exception 'Only admins can publish the join page' using errcode = '42501';
  end if;
  -- One publish at a time, so the check below sees the one before it.
  perform pg_advisory_xact_lock(hashtextextended('join page publish', 0));
  if p_version is not null and p_version <> public.join_page_version() then
    raise exception 'The join page or its tiers changed since this editor loaded them' using errcode = '55000';
  end if;
  if not public.join_page_content_valid(p_content) then
    raise exception 'Invalid join page' using errcode = '22023';
  end if;

  -- Stored trimmed, as the page shows it.
  clean := jsonb_build_object(
    'heading', btrim(p_content ->> 'heading'),
    'subheading', btrim(p_content ->> 'subheading'),
    'benefits', (select jsonb_agg(b || jsonb_build_object('name', btrim(b ->> 'name'), 'description', btrim(b ->> 'description')) order by n)
                 from jsonb_array_elements(p_content -> 'benefits') with ordinality as x(b, n)),
    'steps', coalesce((select jsonb_agg(s || jsonb_build_object('name', btrim(s ->> 'name'), 'description', btrim(s ->> 'description')) order by n)
                       from jsonb_array_elements(p_content -> 'steps') with ordinality as x(s, n)), '[]'::jsonb));

  if p_tiers is not null then
    if jsonb_typeof(p_tiers) <> 'array' or jsonb_array_length(p_tiers) not between 1 and 6 then
      raise exception 'Invalid tiers' using errcode = '22023';
    end if;
    -- Each tier: an offered tier's id (or null), a name of 1-60 characters, a whole-dollar price above 0.
    -- Names unique among the list, ignoring case and spaces; ids not repeated.
    if exists (
      select 1 from jsonb_array_elements(p_tiers) t
      where jsonb_typeof(t) <> 'object'
        or jsonb_typeof(t -> 'name') <> 'string' or length(btrim(t ->> 'name')) not between 1 and 60
        or jsonb_typeof(t -> 'price_cad') <> 'number' or (t ->> 'price_cad') !~ '^[0-9]+$' or (t ->> 'price_cad')::bigint not between 1 and 100000
        or (t ? 'id' and jsonb_typeof(t -> 'id') <> 'null'
            and not exists (select 1 from public.tiers o where o.id::text = t ->> 'id' and o.archived_at is null))
    ) or (select count(distinct lower(btrim(t ->> 'name'))) <> count(*) from jsonb_array_elements(p_tiers) t)
      or (select count(distinct t ->> 'id') <> count(t ->> 'id') from jsonb_array_elements(p_tiers) t) then
      raise exception 'Invalid tiers' using errcode = '22023';
    end if;

    -- Tiers left out first, so their names are free for the rest.
    perform public.archive_tier(o.id)
    from public.tiers o
    where o.archived_at is null
      and o.id::text not in (select t ->> 'id' from jsonb_array_elements(p_tiers) t where t ->> 'id' is not null);

    -- Tiers being renamed step aside first, so names can swap or rotate in one publish.
    update public.tiers o set name = o.id::text
    from jsonb_array_elements(p_tiers) t
    where o.archived_at is null and o.id::text = t ->> 'id'
      and lower(btrim(o.name)) <> lower(btrim(t ->> 'name'));

    for tier in select t from jsonb_array_elements(p_tiers) with ordinality as x(t, n) order by n loop
      if tier ->> 'id' is null then
        result := public.add_tier(tier ->> 'name', (tier ->> 'price_cad')::integer);
        if result <> 'added' then
          raise exception '%', result using errcode = case when result = 'name_taken' then '23505' else '22023' end;
        end if;
      else
        tier_id := (tier ->> 'id')::uuid;
        result := public.update_tier(tier_id, tier ->> 'name', (tier ->> 'price_cad')::integer);
        if result <> 'updated' then
          raise exception '%', result using errcode = case when result = 'name_taken' then '23505' else '22023' end;
        end if;
      end if;
    end loop;
  end if;

  insert into public.join_page (id, content, published_at, published_by)
  values (true, clean, published, public.current_person_id())
  on conflict (id) do update
    set content = excluded.content, published_at = excluded.published_at, published_by = excluded.published_by;
  return jsonb_build_object('published_at', published, 'version', public.join_page_version());
end;
$$;

revoke execute on function public.publish_join_page(jsonb, jsonb, text) from public, anon;
grant execute on function public.publish_join_page(jsonb, jsonb, text) to authenticated;
