\set ON_ERROR_STOP 1
-- Join page content and tiers: supabase/migrations/20261128000400_join_page.sql,
-- docs/launch/backend-needed.md, section 8. Every check raises on failure.
create schema t;
create or replace function t.eq(label text, got anyelement, want anyelement) returns void language plpgsql as $$
begin
  if got is distinct from want then raise exception 'FAIL %: got %, want %', label, got, want; end if;
  raise notice 'ok  %', label;
end $$;
-- The error code a call raises, or 'none'.
create or replace function t.code(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'none';
exception when others then
  return sqlstate;
end $$;
-- Sign in: a fresh sign-in in the JWT, so is_admin() is true for an admin.
create or replace function t.as_user(p_user uuid, p_role text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_user::text, false);
  perform set_config('request.jwt.claims',
    jsonb_build_object('amr', jsonb_build_array(jsonb_build_object('method', 'otp', 'timestamp', extract(epoch from now())::bigint)))::text, false);
  execute format('set role %I', p_role);
end $$;
grant usage on schema t to anon, authenticated; grant execute on all functions in schema t to anon, authenticated;

-- ---------- fixture: one admin, one signed-in non-admin ----------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@example.org'),
  ('00000000-0000-0000-0000-0000000000b2', 'member@example.org');
insert into public.people (id, email, first_name, user_id) values
  ('10000000-0000-0000-0000-0000000000a1', 'admin@example.org', 'Ada', '00000000-0000-0000-0000-0000000000a1'),
  ('10000000-0000-0000-0000-0000000000b2', 'member@example.org', 'Mo', '00000000-0000-0000-0000-0000000000b2');
insert into public.admins (person_id) values ('10000000-0000-0000-0000-0000000000a1');

-- A valid page: 3 benefits, 1 step.
create function t.page(p_heading text default 'Join us') returns jsonb language sql as $$
  select jsonb_build_object(
    'heading', p_heading,
    'subheading', 'Shape local work.',
    'benefits', jsonb_build_array(
      jsonb_build_object('id', 'a', 'icon', 'Vote', 'name', 'Vote', 'description', 'Elect the board.'),
      jsonb_build_object('id', 'b', 'icon', 'Megaphone', 'name', 'Speak', 'description', 'Set the direction.'),
      jsonb_build_object('id', 'c', 'icon', 'UsersRound', 'name', 'Meet', 'description', 'Meet neighbours.')),
    'steps', jsonb_build_array(
      jsonb_build_object('id', 's', 'icon', 'Mail', 'name', 'Check your email', 'description', 'Your receipt is there.')))
$$;
grant execute on function t.page(text) to anon, authenticated;

-- ---------- the public, before anything is published ----------
set role anon;
select t.eq('nothing published: content is null', (public.get_join_page() -> 'content'), 'null'::jsonb);
select t.eq('the seeded tiers are offered, in order',
  (select array_agg(e ->> 'name' order by n) from jsonb_array_elements(public.get_join_page() -> 'tiers') with ordinality x(e, n)),
  array['Gold', 'Silver', 'Bronze']);
select t.eq('tiers show only id, name and price',
  (select array_agg(k order by k) from jsonb_object_keys(public.get_join_page() -> 'tiers' -> 0) k), array['id', 'name', 'price_cad']);
select t.eq('the public can''t publish', t.code($$select public.publish_join_page(t.page())$$), '42501');
reset role;
select t.as_user('00000000-0000-0000-0000-0000000000a1', 'authenticated');
select public.publish_join_page(t.page());
reset role;
set role anon;
select t.eq('the public sees no rows in the table itself (RLS)', (select count(*) from public.join_page), 0::bigint);
reset role;
delete from public.join_page;
set role anon;
reset role;

-- ---------- a signed-in non-admin ----------
select t.as_user('00000000-0000-0000-0000-0000000000b2', 'authenticated');
select t.eq('a non-admin can''t publish', t.code($$select public.publish_join_page(t.page())$$), '42501');
reset role;

-- ---------- the admin ----------
select t.as_user('00000000-0000-0000-0000-0000000000a1', 'authenticated');

-- Content rules.
select t.eq('valid page publishes', t.code($$select public.publish_join_page(t.page())$$), 'none');
select t.eq('heading over 50', t.code($$select public.publish_join_page(t.page(repeat('a', 51)))$$), '22023');
select t.eq('empty heading', t.code($$select public.publish_join_page(t.page('   '))$$), '22023');
select t.eq('2 benefits', t.code($$select public.publish_join_page(jsonb_set(t.page(), '{benefits}', (t.page() -> 'benefits') - 2))$$), '22023');
select t.eq('6 benefits', t.code($$select public.publish_join_page(jsonb_set(t.page(), '{benefits}',
  (t.page() -> 'benefits') || jsonb_build_array(
    jsonb_build_object('id', 'd', 'icon', 'Star', 'name', 'D', 'description', 'D.'),
    jsonb_build_object('id', 'e', 'icon', 'Star', 'name', 'E', 'description', 'E.'),
    jsonb_build_object('id', 'f', 'icon', 'Star', 'name', 'F', 'description', 'F.'))))$$), '22023');
select t.eq('no steps is fine', t.code($$select public.publish_join_page(jsonb_set(t.page(), '{steps}', '[]'))$$), 'none');
select t.eq('4 steps', t.code($$select public.publish_join_page(jsonb_set(t.page(), '{steps}',
  (select jsonb_agg(jsonb_build_object('id', 's' || i, 'icon', 'Mail', 'name', 'Step', 'description', 'Do it.')) from generate_series(1, 4) i)))$$), '22023');
select t.eq('benefit description over 100', t.code($$select public.publish_join_page(jsonb_set(t.page(), '{benefits,0,description}', to_jsonb(repeat('a', 101))))$$), '22023');
select t.eq('step description of 120 is fine', t.code($$select public.publish_join_page(jsonb_set(t.page(), '{steps,0,description}', to_jsonb(repeat('a', 120))))$$), 'none');
select t.eq('name over 40', t.code($$select public.publish_join_page(jsonb_set(t.page(), '{benefits,1,name}', to_jsonb(repeat('a', 41))))$$), '22023');
select t.eq('icon not a lucide-style name', t.code($$select public.publish_join_page(jsonb_set(t.page(), '{benefits,0,icon}', '"<svg>"'))$$), '22023');
select t.eq('repeated benefit ids', t.code($$select public.publish_join_page(jsonb_set(t.page(), '{benefits,1,id}', '"a"'))$$), '22023');
select t.eq('an extra key', t.code($$select public.publish_join_page(t.page() || '{"script": "x"}')$$), '22023');
select t.eq('an extra key in an item', t.code($$select public.publish_join_page(jsonb_set(t.page(), '{benefits,0,url}', '"x"'))$$), '22023');

-- Stored trimmed, with who and when.
select public.publish_join_page(jsonb_set(t.page('  Join us  '), '{benefits,0,name}', '"  Vote  "'));
reset role;
select t.eq('stored trimmed', (select content ->> 'heading' from public.join_page), 'Join us');
select t.eq('item trimmed', (select content -> 'benefits' -> 0 ->> 'name' from public.join_page), 'Vote');
select t.eq('published_by is the admin', (select published_by from public.join_page), '10000000-0000-0000-0000-0000000000a1'::uuid);
select t.eq('one row only', (select count(*) from public.join_page), 1::bigint);
set role anon;
select t.eq('the public reads the published content', (public.get_join_page() -> 'content' ->> 'heading'), 'Join us');
reset role;

-- Tiers: rename one, drop one, add one. No reordering: stored order, the new one last.
select t.as_user('00000000-0000-0000-0000-0000000000a1', 'authenticated');
select public.publish_join_page(t.page(), jsonb_build_array(
  jsonb_build_object('id', null, 'name', 'Friend', 'price_cad', 5),
  jsonb_build_object('id', (select id from public.tiers where name = 'Silver'), 'name', 'Member', 'price_cad', 30),
  jsonb_build_object('id', (select id from public.tiers where name = 'Gold'), 'name', 'Gold', 'price_cad', 50)));
select t.eq('tiers in their stored order, the new one last, with the new names',
  (select array_agg(e ->> 'name' || ':' || (e ->> 'price_cad') order by n) from jsonb_array_elements(public.get_join_page() -> 'tiers') with ordinality x(e, n)),
  array['Gold:50', 'Member:30', 'Friend:5']);
reset role;
select t.eq('a dropped tier is archived, not deleted', (select archived_at is not null from public.tiers where name = 'Bronze'), true);

-- Tier rules, and nothing half-applied when one fails.
select t.as_user('00000000-0000-0000-0000-0000000000a1', 'authenticated');
select t.eq('no tiers', t.code($$select public.publish_join_page(t.page(), '[]')$$), '22023');
select t.eq('price 0', t.code($$select public.publish_join_page(t.page(), '[{"id": null, "name": "Free", "price_cad": 0}]')$$), '22023');
select t.eq('price with cents', t.code($$select public.publish_join_page(t.page(), '[{"id": null, "name": "Odd", "price_cad": 9.5}]')$$), '22023');
select t.eq('same name twice', t.code($$select public.publish_join_page(t.page(), '[{"id": null, "name": "A", "price_cad": 1}, {"id": null, "name": " a ", "price_cad": 2}]')$$), '22023');
select t.eq('an archived tier''s id', t.code(format($$select public.publish_join_page(t.page(), '[{"id": "%s", "name": "Bronze", "price_cad": 10}]')$$,
  (select id from public.tiers where name = 'Bronze'))), '22023');
select t.eq('a failed publish changes nothing', t.code($$select public.publish_join_page(t.page('Changed'), '[]')$$), '22023');
reset role;
select t.eq('content unchanged after a failure', (select content ->> 'heading' from public.join_page), 'Join us');
select t.eq('tiers unchanged after a failure', (select count(*) from public.tiers where archived_at is null), 3::bigint);

-- ---------- a publish from an older copy (20261202000700_join_page_version) ----------
select t.as_user('00000000-0000-0000-0000-0000000000a1', 'authenticated');
create temp table v as select public.get_join_page() ->> 'version' as loaded;
select t.eq('the version is given', (select loaded ~ '^[0-9a-f]{32}$' from v), true);
select t.eq('publishing with the version loaded', t.code(format($$select public.publish_join_page(t.page('First'), null, %L)$$, (select loaded from v))), 'none');
select t.eq('the version moved', (select loaded <> public.get_join_page() ->> 'version' from v), true);
select t.eq('publishing again from the older copy: refused', t.code(format($$select public.publish_join_page(t.page('Second'), '[{"id": null, "name": "Only", "price_cad": 1}]', %L)$$, (select loaded from v))), '55000');
reset role;
select t.eq('and nothing changed', (select content ->> 'heading' from public.join_page) || '|' || (select count(*) from public.tiers where archived_at is null), 'First|3');
-- A tier changed from Payments since the editor loaded.
select t.as_user('00000000-0000-0000-0000-0000000000a1', 'authenticated');
create temp table v2 as select public.get_join_page() ->> 'version' as loaded;
select public.update_tier((select id from public.tiers where name = 'Gold'), 'Gold', 75);
select t.eq('a price changed elsewhere: refused', t.code(format($$select public.publish_join_page(t.page('Third'), null, %L)$$, (select loaded from v2))), '55000');
select t.eq('with the current version: published', t.code(format($$select public.publish_join_page(t.page('Third'), null, %L)$$, public.get_join_page() ->> 'version')), 'none');
select t.eq('no version given: published, as before', t.code($$select public.publish_join_page(t.page('Fourth'))$$), 'none');
select t.eq('the version function itself is not callable', t.code($$select public.join_page_version()$$), '42501');
reset role;

-- ---------- the version a publish returns (20261202000800_publish_join_page_returns_version) ----------
select t.as_user('00000000-0000-0000-0000-0000000000a1', 'authenticated');
create temp table r as select public.publish_join_page(t.page('Fifth'), null, public.get_join_page() ->> 'version') as got;
select t.eq('a publish returns its published_at and version', (select array_agg(k order by k) from r, jsonb_object_keys(r.got) k), array['published_at', 'version']);
select t.eq('the version returned is the current one', (select got ->> 'version' from r), public.get_join_page() ->> 'version');
select t.eq('published_at returned is the one stored', (select (got ->> 'published_at')::timestamptz from r), (public.get_join_page() ->> 'published_at')::timestamptz);
select t.eq('publishing with the version returned', t.code(format($$select public.publish_join_page(t.page('Sixth'), null, %L)$$, (select got ->> 'version' from r))), 'none');
select t.eq('an older returned version: refused', t.code(format($$select public.publish_join_page(t.page('Seventh'), null, %L)$$, (select got ->> 'version' from r))), '55000');
reset role;
select t.eq('only signed-in users may call it, as before (anon includes public)',
  array[has_function_privilege('anon', 'public.publish_join_page(jsonb, jsonb, text)', 'execute'),
        has_function_privilege('authenticated', 'public.publish_join_page(jsonb, jsonb, text)', 'execute')],
  array[false, true]);

select 'ALL JOIN PAGE TESTS PASSED';
