-- The join page's content, and the tiers it offers, published together from /admin/join-page.
-- Spec: docs/backend/launch-gaps/join-page.md. Rules match src/features/join-page/model.ts (LIMITS, validate).
--
-- One row: the published heading, subheading, benefits and "What happens next" steps. No row means nothing has
-- been published yet, and the join pages show today's copy. Tiers stay in public.tiers; publishing applies the
-- admin's tier list through the existing tier functions (add_tier, update_tier, archive_tier, reorder_tiers),
-- in the same transaction as the content, so one Publish changes everything or nothing.

create table public.join_page (
  id boolean primary key default true check (id),
  content jsonb not null,
  published_at timestamptz not null default now(),
  published_by uuid references public.people (id) on delete set null
);

-- RLS on and no policies: everything goes through get_join_page and publish_join_page.
alter table public.join_page enable row level security;

-- ---------- checking ----------

-- One benefit or step: exactly id, icon, name and description, each a string within its limit.
create function public.join_page_item_valid(p_item jsonb, p_description_max integer)
returns boolean
language sql immutable set search_path = ''
as $$
  select jsonb_typeof(p_item) = 'object'
    and (select array_agg(k order by k) from jsonb_object_keys(p_item) k) = array['description', 'icon', 'id', 'name']
    and jsonb_typeof(p_item -> 'id') = 'string' and length(p_item ->> 'id') between 1 and 64
    and jsonb_typeof(p_item -> 'icon') = 'string' and (p_item ->> 'icon') ~ '^[A-Z][A-Za-z0-9]{0,63}$'
    and jsonb_typeof(p_item -> 'name') = 'string' and length(btrim(p_item ->> 'name')) between 1 and 40
    and jsonb_typeof(p_item -> 'description') = 'string'
    and length(btrim(p_item ->> 'description')) between 1 and p_description_max
$$;

-- The whole content: heading 1-50, subheading 1-160, 3-5 benefits (description up to 100), 0-3 steps
-- (description up to 120), ids unique within each list, and no other keys.
create function public.join_page_content_valid(p_content jsonb)
returns boolean
language sql immutable set search_path = ''
as $$
  select coalesce(
    jsonb_typeof(p_content) = 'object'
    and (select array_agg(k order by k) from jsonb_object_keys(p_content) k) = array['benefits', 'heading', 'steps', 'subheading']
    and jsonb_typeof(p_content -> 'heading') = 'string' and length(btrim(p_content ->> 'heading')) between 1 and 50
    and jsonb_typeof(p_content -> 'subheading') = 'string' and length(btrim(p_content ->> 'subheading')) between 1 and 160
    and jsonb_typeof(p_content -> 'benefits') = 'array' and jsonb_array_length(p_content -> 'benefits') between 3 and 5
    and jsonb_typeof(p_content -> 'steps') = 'array' and jsonb_array_length(p_content -> 'steps') between 0 and 3
    and (select bool_and(public.join_page_item_valid(b, 100)) from jsonb_array_elements(p_content -> 'benefits') b)
    and coalesce((select bool_and(public.join_page_item_valid(s, 120)) from jsonb_array_elements(p_content -> 'steps') s), true)
    and (select count(distinct b ->> 'id') = count(*) from jsonb_array_elements(p_content -> 'benefits') b)
    and (select count(distinct s ->> 'id') = count(*) from jsonb_array_elements(p_content -> 'steps') s),
    false)
$$;

-- ---------- reading (the join pages, signed out) ----------

-- { content: the published content or null, published_at, tiers: the tiers offered, in order }.
-- Open to everyone: it's what the public join page shows. Tiers give only what the page shows.
create function public.get_join_page()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'content', (select j.content from public.join_page j),
    'published_at', (select j.published_at from public.join_page j),
    'tiers', coalesce(
      (select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'price_cad', t.price_cad) order by t.position)
       from public.tiers t where t.archived_at is null),
      '[]'::jsonb)
  )
$$;

-- ---------- publishing (admins) ----------

-- p_content: the content (checked above). p_tiers: every tier to offer, in order, as
-- [{ "id": uuid or null for a new tier, "name": text, "price_cad": integer }], 1 to 6 of them; offered tiers
-- left out are archived (people on them keep them), or null to leave tiers as they are.
-- Raises 42501 for a non-admin, 22023 for anything invalid, 23505 ('name_taken') when a name clashes.
-- Returns the new published_at.
create function public.publish_join_page(p_content jsonb, p_tiers jsonb default null)
returns timestamptz
language plpgsql security definer set search_path = ''
as $$
declare
  clean jsonb;
  tier jsonb;
  result text;
  tier_id uuid;
  ordered uuid[] := '{}';
  published timestamptz := now();
begin
  if not public.is_admin() then
    raise exception 'Only admins can publish the join page' using errcode = '42501';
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
        select o.id into tier_id from public.tiers o
        where o.archived_at is null and lower(btrim(o.name)) = lower(btrim(tier ->> 'name'));
      else
        tier_id := (tier ->> 'id')::uuid;
        result := public.update_tier(tier_id, tier ->> 'name', (tier ->> 'price_cad')::integer);
        if result <> 'updated' then
          raise exception '%', result using errcode = case when result = 'name_taken' then '23505' else '22023' end;
        end if;
      end if;
      ordered := ordered || tier_id;
    end loop;
    perform public.reorder_tiers(ordered);
  end if;

  insert into public.join_page (id, content, published_at, published_by)
  values (true, clean, published, public.current_person_id())
  on conflict (id) do update
    set content = excluded.content, published_at = excluded.published_at, published_by = excluded.published_by;
  return published;
end;
$$;

-- ---------- access ----------

revoke execute on function public.publish_join_page(jsonb, jsonb) from public, anon;
grant execute on function public.publish_join_page(jsonb, jsonb) to authenticated;
grant execute on function public.get_join_page() to anon, authenticated;
