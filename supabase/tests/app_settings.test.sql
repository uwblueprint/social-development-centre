-- Tests for 20261202002100_app_settings.sql. Each check raises if it fails.

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'suhanya@example.org'),
  ('00000000-0000-0000-0000-0000000000b2', 'member@example.org');
insert into public.people (id, email, first_name, last_name, user_id) values
  ('10000000-0000-0000-0000-0000000000a1', 'suhanya@example.org', 'Suhanya', 'K', '00000000-0000-0000-0000-0000000000a1'),
  ('10000000-0000-0000-0000-0000000000b2', 'member@example.org', 'Plain', 'Member', '00000000-0000-0000-0000-0000000000b2');
insert into public.admins (person_id) values ('10000000-0000-0000-0000-0000000000a1');

create schema t;
grant usage on schema t to public;
create function t.as_user(p_user uuid, p_role text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_user::text, false);
  perform set_config('request.jwt.claims',
    jsonb_build_object('amr', jsonb_build_array(jsonb_build_object('method', 'otp', 'timestamp', extract(epoch from now())::bigint)))::text, false);
  execute format('set role %I', p_role);
end;
$$;
create function t.ok(p_name text, p_ok boolean) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAIL %', p_name; end if;
  raise notice 'ok  %', p_name;
end;
$$;
create function t.code(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'ok';
exception when others then
  return sqlstate;
end;
$$;
grant execute on all functions in schema t to public;

-- ---------- an admin ----------
select t.as_user('00000000-0000-0000-0000-0000000000a1', 'authenticated');
select t.ok('nothing saved: null', public.get_reply_to() is null);
select t.ok('saves', t.code($$select public.set_reply_to('  Replies@WaterlooRegion.org ')$$) = 'ok');
select t.ok('reads it back trimmed and lowercased', public.get_reply_to() = 'replies@waterlooregion.org');
select t.ok('saves again over it', t.code($$select public.set_reply_to('other@example.org')$$) = 'ok');
select t.ok('reads the new one', public.get_reply_to() = 'other@example.org');
select t.ok('not an address', t.code($$select public.set_reply_to('not an address')$$) = '22023');
select t.ok('empty', t.code($$select public.set_reply_to('   ')$$) = '22023');
select t.ok('null', t.code($$select public.set_reply_to(null)$$) = '22023');
select t.ok('two addresses', t.code($$select public.set_reply_to('a@example.org, b@example.org')$$) = '22023');
select t.ok('a name and brackets', t.code($$select public.set_reply_to('Evil <a@example.org>')$$) = '22023');
select t.ok('a line break', t.code(format('select public.set_reply_to(%L)', E'a@example.org\r\nBcc: b@example.org')) = '22023');
select t.ok('too long', t.code(format('select public.set_reply_to(%L)', repeat('a', 250) || '@example.org')) = '22023');
select t.ok('a refused address changes nothing', public.get_reply_to() = 'other@example.org');
select t.ok('cannot read the table directly', t.code($$select * from public.app_settings$$) = '42501');
select t.ok('cannot write the table directly', t.code($$update public.app_settings set reply_to = 'x@example.org'$$) = '42501');
reset role;
select t.ok('one row, with who saved it', (select count(*) = 1 and min(updated_by::text) = '10000000-0000-0000-0000-0000000000a1' from public.app_settings));
select t.ok('only one row can exist', t.code($$insert into public.app_settings (id, reply_to) values (false, 'x@example.org')$$) = '23514');
select t.ok('the table checks the address too', t.code($$update public.app_settings set reply_to = 'nope'$$) = '23514');

-- ---------- not an admin ----------
select t.as_user('00000000-0000-0000-0000-0000000000b2', 'authenticated');
select t.ok('a non-admin cannot read it', t.code($$select public.get_reply_to()$$) = '42501');
select t.ok('a non-admin cannot save it', t.code($$select public.set_reply_to('x@example.org')$$) = '42501');
select t.ok('a non-admin cannot read the table', t.code($$select * from public.app_settings$$) = '42501');
reset role;
set role anon;
select t.ok('anon cannot read it', t.code($$select public.get_reply_to()$$) = '42501');
select t.ok('anon cannot save it', t.code($$select public.set_reply_to('x@example.org')$$) = '42501');
select t.ok('anon cannot read the table', t.code($$select * from public.app_settings$$) = '42501');
reset role;

-- ---------- the server ----------
set role service_role;
select t.ok('the server reads the table', (select reply_to from public.app_settings) = 'other@example.org');
select t.ok('the server cannot write it', t.code($$update public.app_settings set reply_to = 'x@example.org'$$) = '42501');
reset role;

-- ---------- conventions ----------
select t.ok('security definer', (select bool_and(prosecdef) from pg_proc where oid in ('public.get_reply_to()'::regprocedure, 'public.set_reply_to(text)'::regprocedure)));
select t.ok('empty search_path', (select bool_and(proconfig = array['search_path=""']) from pg_proc
  where oid in ('public.get_reply_to()'::regprocedure, 'public.set_reply_to(text)'::regprocedure)));
select t.ok('public cannot run them', not exists (select 1 from pg_proc p, aclexplode(p.proacl) a
  where p.oid in ('public.get_reply_to()'::regprocedure, 'public.set_reply_to(text)'::regprocedure) and a.grantee = 0));
select t.ok('anon cannot run them', not has_function_privilege('anon', 'public.get_reply_to()', 'execute')
  and not has_function_privilege('anon', 'public.set_reply_to(text)', 'execute'));
select t.ok('admins sign in as authenticated', has_function_privilege('authenticated', 'public.get_reply_to()', 'execute')
  and has_function_privilege('authenticated', 'public.set_reply_to(text)', 'execute'));
select t.ok('row level security on', (select relrowsecurity from pg_class where oid = 'public.app_settings'::regclass));

select 'ALL APP SETTINGS TESTS PASSED';
