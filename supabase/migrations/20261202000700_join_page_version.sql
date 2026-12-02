-- Publishing from an editor that was opened before someone else's publish sent that editor's old tier list:
-- a tier the other admin had added was archived and prices went back, with no warning. The editor now says
-- which version it loaded, and a publish from an older one is refused.

-- What an editor loaded: when the page was last published, and the tiers offered with their names and prices
-- (tiers also change from Payments). Their order isn't part of it: publishing doesn't reorder.
create function public.join_page_version()
returns text
language sql stable security definer set search_path = ''
as $$
  select md5(
    coalesce((select j.published_at::text from public.join_page j), '') || '|' ||
    coalesce((select string_agg(t.id::text || ':' || t.name || ':' || t.price_cad, ',' order by t.id)
              from public.tiers t where t.archived_at is null), ''))
$$;
revoke execute on function public.join_page_version() from public, anon, authenticated;

-- As before, plus version.
create or replace function public.get_join_page()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'content', (select j.content from public.join_page j),
    'published_at', (select j.published_at from public.join_page j),
    'tiers', coalesce(
      (select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'price_cad', t.price_cad) order by t.position)
       from public.tiers t where t.archived_at is null),
      '[]'::jsonb),
    'version', public.join_page_version()
  )
$$;

-- As before (20261128000400_join_page), plus p_version: the version the editor loaded, from get_join_page.
-- When given and no longer current, raises 55000 and changes nothing. Null skips the check.
drop function public.publish_join_page(jsonb, jsonb);
create function public.publish_join_page(p_content jsonb, p_tiers jsonb default null, p_version text default null)
returns timestamptz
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
  return published;
end;
$$;

revoke execute on function public.publish_join_page(jsonb, jsonb, text) from public, anon;
grant execute on function public.publish_join_page(jsonb, jsonb, text) to authenticated;
