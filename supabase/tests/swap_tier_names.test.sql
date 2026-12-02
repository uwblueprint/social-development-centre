\set ON_ERROR_STOP 1
-- Swapping and rotating tier names in one publish: supabase/migrations/20261202002010_swap_tier_names.sql.
-- Every check raises on failure.
create schema t;
create or replace function t.eq(label text, got anyelement, want anyelement) returns void language plpgsql as $$
begin
  if got is distinct from want then raise exception 'FAIL %: got %, want %', label, got, want; end if;
  raise notice 'ok  %', label;
end $$;
create or replace function t.code(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'none';
exception when others then
  return sqlstate;
end $$;
create or replace function t.as_user(p_user uuid, p_role text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_user::text, false);
  perform set_config('request.jwt.claims',
    jsonb_build_object('amr', jsonb_build_array(jsonb_build_object('method', 'otp', 'timestamp', extract(epoch from now())::bigint)))::text, false);
  execute format('set role %I', p_role);
end $$;
create function t.page() returns jsonb language sql as $$
  select jsonb_build_object(
    'heading', 'Join us',
    'subheading', 'Shape local work.',
    'benefits', jsonb_build_array(
      jsonb_build_object('id', 'a', 'icon', 'Vote', 'name', 'Vote', 'description', 'Elect the board.'),
      jsonb_build_object('id', 'b', 'icon', 'Megaphone', 'name', 'Speak', 'description', 'Set the direction.'),
      jsonb_build_object('id', 'c', 'icon', 'UsersRound', 'name', 'Meet', 'description', 'Meet neighbours.')),
    'steps', '[]'::jsonb)
$$;
-- The seeded tiers by their first name, so checks follow ids through renames.
create table t.seed as select name as label, id from public.tiers;
create function t.id(p_label text) returns uuid language sql as $$ select id from t.seed where label = p_label $$;
create function t.tier(p_label text, p_name text, p_price integer) returns jsonb language sql as $$
  select jsonb_build_object('id', t.id(p_label), 'name', p_name, 'price_cad', p_price)
$$;
create function t.offered() returns text[] language sql as $$
  select array_agg(e ->> 'name' || ':' || (e ->> 'price_cad') order by n)
  from jsonb_array_elements(public.get_join_page() -> 'tiers') with ordinality x(e, n)
$$;
create function t.name_of(p_label text) returns text language sql as $$ select name from public.tiers where id = t.id(p_label) $$;
grant usage on schema t to anon, authenticated;
grant select on all tables in schema t to anon, authenticated;
grant execute on all functions in schema t to anon, authenticated;

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a1', 'admin@example.org');
insert into public.people (id, email, first_name, user_id) values
  ('10000000-0000-0000-0000-0000000000a1', 'admin@example.org', 'Ada', '00000000-0000-0000-0000-0000000000a1');
insert into public.admins (person_id) values ('10000000-0000-0000-0000-0000000000a1');
insert into public.tier_plans (tier_id, price_cad, live, paypal_plan_id)
values ((select id from t.seed where label = 'Gold'), 50, false, 'P-GOLD-50');

-- ---------- swap two ----------
select t.as_user('00000000-0000-0000-0000-0000000000a1', 'authenticated');
create temp table r1 as select public.publish_join_page(t.page(),
  jsonb_build_array(t.tier('Gold', 'Silver', 50), t.tier('Silver', 'Gold', 25), t.tier('Bronze', 'Bronze', 10)),
  public.get_join_page() ->> 'version') as got;
select t.eq('two names swapped in one publish', array[t.name_of('Gold'), t.name_of('Silver'), t.name_of('Bronze')], array['Silver', 'Gold', 'Bronze']);
select t.eq('same ids, prices and order', t.offered(), array['Silver:50', 'Gold:25', 'Bronze:10']);
select t.eq('the version returned is the current one', (select got ->> 'version' from r1), public.get_join_page() ->> 'version');
reset role;
select t.eq('nothing archived or added', (select count(*) filter (where archived_at is null) || '/' || count(*) from public.tiers), '3/3');
select t.eq('the PayPal plan is untouched', (select tier_id = t.id('Gold') and price_cad = 50 and paypal_plan_id = 'P-GOLD-50' from public.tier_plans), true);

-- ---------- rotate three ----------
select t.as_user('00000000-0000-0000-0000-0000000000a1', 'authenticated');
select t.eq('a rotation of three publishes (Silver, Gold, Bronze to Gold, Bronze, Silver)', t.code($$select public.publish_join_page(t.page(),
  jsonb_build_array(t.tier('Gold', 'Gold', 50), t.tier('Silver', 'Bronze', 25), t.tier('Bronze', 'Silver', 10)))$$), 'none');
select t.eq('each tier has its new name, same prices and order', t.offered(), array['Gold:50', 'Bronze:25', 'Silver:10']);
select t.eq('another rotation of three publishes', t.code($$select public.publish_join_page(t.page(),
  jsonb_build_array(t.tier('Gold', 'Bronze', 50), t.tier('Silver', 'Gold', 25), t.tier('Bronze', 'Silver', 10)))$$), 'none');
select t.eq('each name moved one along', array[t.name_of('Gold'), t.name_of('Silver'), t.name_of('Bronze')], array['Bronze', 'Gold', 'Silver']);
select t.eq('a case-only rename, with a swap', t.code($$select public.publish_join_page(t.page(),
  jsonb_build_array(t.tier('Gold', 'BRONZE', 50), t.tier('Silver', 'Silver', 25), t.tier('Bronze', 'Gold', 10)))$$), 'none');
select t.eq('stored as typed', t.offered(), array['BRONZE:50', 'Silver:25', 'Gold:10']);
reset role;
select t.eq('no tier is left with a stand-in name', (select count(*) from public.tiers where name ~ '^[0-9a-f-]{36}$'), 0::bigint);

-- ---------- a name freed in the same publish ----------
select t.as_user('00000000-0000-0000-0000-0000000000a1', 'authenticated');
select t.eq('rename to the name of a tier left out', t.code($$select public.publish_join_page(t.page(),
  jsonb_build_array(t.tier('Gold', 'Gold', 50), t.tier('Silver', 'Silver', 25)))$$), 'none');
select t.eq('the left-out tier is gone from the page, the rename kept', t.offered(), array['Gold:50', 'Silver:25']);
reset role;
select t.eq('the left-out tier is archived', (select archived_at is not null from public.tiers where id = t.id('Bronze')), true);
select t.as_user('00000000-0000-0000-0000-0000000000a1', 'authenticated');
select t.eq('a new tier, listed first, takes a name a kept tier gives up', t.code($$select public.publish_join_page(t.page(),
  jsonb_build_array(jsonb_build_object('id', null, 'name', 'Gold', 'price_cad', 100), t.tier('Gold', 'Patron', 50), t.tier('Silver', 'Silver', 25)))$$), 'none');
select t.eq('the new one last, the renamed one kept', t.offered(), array['Patron:50', 'Silver:25', 'Gold:100']);
reset role;
select t.eq('the new Gold is a new row', (select id <> t.id('Gold') from public.tiers where name = 'Gold' and archived_at is null), true);

-- ---------- what was refused before still is ----------
select t.as_user('00000000-0000-0000-0000-0000000000a1', 'authenticated');
select t.eq('the same name twice', t.code($$select public.publish_join_page(t.page(),
  jsonb_build_array(t.tier('Gold', 'Same', 50), t.tier('Silver', ' same ', 25)))$$), '22023');
select t.eq('an older version', t.code(format($$select public.publish_join_page(t.page(), null, %L)$$, (select got ->> 'version' from r1))), '55000');
reset role;
-- A tier literally named another tier's id: the stand-in name is taken, so the publish fails whole.
update public.tiers set name = t.id('Silver')::text where name = 'Gold' and archived_at is null;
select t.as_user('00000000-0000-0000-0000-0000000000a1', 'authenticated');
create temp table snap as select t.offered() as offered;
select t.eq('a stand-in name already taken fails as name taken', t.code($$select public.publish_join_page(t.page(),
  (select jsonb_agg(case when e ->> 'name' = 'Silver' then e || '{"name": "Second"}' else e end order by n)
   from jsonb_array_elements(public.get_join_page() -> 'tiers') with ordinality x(e, n)))$$), '23505');
select t.eq('and changes nothing', t.offered(), (select offered from snap));
reset role;

select t.eq('only signed-in users may call it, as before',
  array[has_function_privilege('anon', 'public.publish_join_page(jsonb, jsonb, text)', 'execute'),
        has_function_privilege('authenticated', 'public.publish_join_page(jsonb, jsonb, text)', 'execute')],
  array[false, true]);

select 'ALL SWAP TIER NAME TESTS PASSED';
