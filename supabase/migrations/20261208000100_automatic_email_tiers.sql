-- Automatic emails by tier: conditions gain "tiers" (on any of these) and "not_tiers" (on none of these), lists of
-- tier ids. "gifted" in either list stands for people who pay for a gifted membership (a payments row of kind
-- 'gift' above zero), whatever their tier. Someone with no tier never matches "tiers" and is never left out by
-- "not_tiers". Archived tiers keep their ids, so they still match. Emails without the two keys match as before.

-- validate_conditions: as in 20261112000000_automatic_emails_editor.sql, plus the two lists.
create or replace function public.validate_conditions(p jsonb)
returns void
language plpgsql immutable set search_path = ''
as $$
begin
  if jsonb_typeof(p) is distinct from 'object' or p ->> 'version' is distinct from '2'
     or jsonb_typeof(p -> 'only') is distinct from 'array' or jsonb_typeof(p -> 'never') is distinct from 'array'
     or jsonb_typeof(coalesce(p -> 'require', '[]'::jsonb)) <> 'array'
     or jsonb_typeof(coalesce(p -> 'rows', '[]'::jsonb)) <> 'array'
     or jsonb_typeof(coalesce(p -> 'tiers', '[]'::jsonb)) <> 'array'
     or jsonb_typeof(coalesce(p -> 'not_tiers', '[]'::jsonb)) <> 'array'
     or jsonb_typeof(p -> 'joined') is distinct from 'object'
     or coalesce(p -> 'joined' ->> 'op', 'any') not in ('any', 'before', 'after', 'between') then
    raise exception 'Conditions are not in the expected shape' using errcode = '22023';
  end if;
  begin
    perform x::uuid from jsonb_array_elements_text((p -> 'only') || (p -> 'never') || coalesce(p -> 'require', '[]'::jsonb)) x;
    perform x::uuid from jsonb_array_elements_text(coalesce(p -> 'tiers', '[]'::jsonb) || coalesce(p -> 'not_tiers', '[]'::jsonb)) x
    where x <> 'gifted';
    perform (p -> 'joined' ->> 'from')::date, (p -> 'joined' ->> 'to')::date;
  exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow then
    raise exception 'Conditions have a bad tag id or date' using errcode = '22023';
  end;
end;
$$;

-- automatic_email_matches: as in 20261201000100_cancellation_trigger.sql, plus the two lists. A cancellation email
-- uses the tier of the membership they cancelled.
create or replace function public.automatic_email_matches(p_email_id uuid, p_person_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  with rules as (
    select
      e.trigger,
      array(select x::uuid from jsonb_array_elements_text(e.conditions -> 'only') x
            where x::uuid is distinct from e.trigger_tag_id or e.trigger <> 'tag_added') as only_ids,
      array(select x::uuid from jsonb_array_elements_text(coalesce(e.conditions -> 'require', '[]'::jsonb)) x
            where x::uuid is distinct from e.trigger_tag_id or e.trigger <> 'tag_added') as require_ids,
      array(select x::uuid from jsonb_array_elements_text(e.conditions -> 'never') x
            where x::uuid is distinct from e.trigger_tag_id or e.trigger <> 'tag_added') as never_ids,
      array(select x::uuid from jsonb_array_elements_text(coalesce(e.conditions -> 'tiers', '[]'::jsonb)) x
            where x <> 'gifted') as tier_ids,
      array(select x::uuid from jsonb_array_elements_text(coalesce(e.conditions -> 'not_tiers', '[]'::jsonb)) x
            where x <> 'gifted') as not_tier_ids,
      coalesce(e.conditions -> 'tiers', '[]'::jsonb) ? 'gifted' as gifted_in,
      coalesce(e.conditions -> 'not_tiers', '[]'::jsonb) ? 'gifted' as gifted_out,
      coalesce(e.conditions -> 'joined' ->> 'op', 'any') as op,
      (e.conditions -> 'joined' ->> 'from')::date as from_on,
      (e.conditions -> 'joined' ->> 'to')::date as to_on
    from public.automatic_emails e
    where e.id = p_email_id
  )
  select exists (
    select 1
    from rules r,
      lateral (
        select m.joined_at, m.tier_id from public.memberships m
        where m.person_id = p_person_id and r.trigger <> 'cancelled'
        union all
        (select c.joined_at, c.tier_id from public.membership_cancellations c
         where c.person_id = p_person_id and r.trigger = 'cancelled'
           and not exists (select 1 from public.memberships m where m.person_id = p_person_id)
         order by c.cancelled_at desc
         limit 1)
      ) m,
      lateral (select (m.joined_at at time zone 'America/Toronto')::date as joined_on) j,
      lateral (select exists (
        select 1 from public.payments p
        where p.person_id = p_person_id and p.kind = 'gift' and p.amount_cents > 0) as gifted) g
    where (cardinality(r.only_ids) = 0 or exists (
        select 1 from public.member_tags t where t.person_id = p_person_id and t.tag_id = any (r.only_ids)))
      and not exists (
        select 1 from unnest(r.require_ids) need
        where not exists (select 1 from public.member_tags t where t.person_id = p_person_id and t.tag_id = need))
      and not exists (
        select 1 from public.member_tags t where t.person_id = p_person_id and t.tag_id = any (r.never_ids))
      and ((cardinality(r.tier_ids) = 0 and not r.gifted_in) or m.tier_id = any (r.tier_ids) or (r.gifted_in and g.gifted))
      and (m.tier_id is null or not (m.tier_id = any (r.not_tier_ids)))
      and not (r.gifted_out and g.gifted)
      and case r.op
        when 'before' then r.from_on is null or j.joined_on < r.from_on
        when 'after' then r.from_on is null or j.joined_on > r.from_on
        when 'between' then (r.from_on is null or j.joined_on >= least(r.from_on, coalesce(r.to_on, r.from_on)))
                        and (r.to_on is null or j.joined_on <= greatest(r.to_on, coalesce(r.from_on, r.to_on)))
        else true
      end
  )
$$;
