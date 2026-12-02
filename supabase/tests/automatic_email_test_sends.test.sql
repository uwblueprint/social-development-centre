-- Tests for 20261202002110_automatic_email_test_sends.sql. Each check raises if it fails.

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'suhanya@example.org'),
  ('00000000-0000-0000-0000-0000000000a2', 'sarah@example.org'),
  ('00000000-0000-0000-0000-0000000000b2', 'member@example.org');
insert into public.people (id, email, first_name, last_name, user_id) values
  ('10000000-0000-0000-0000-0000000000a1', 'suhanya@example.org', 'Suhanya', 'K', '00000000-0000-0000-0000-0000000000a1'),
  ('10000000-0000-0000-0000-0000000000a2', 'sarah@example.org', 'Sarah', 'R', '00000000-0000-0000-0000-0000000000a2'),
  ('10000000-0000-0000-0000-0000000000b2', 'member@example.org', 'Plain', 'Member', '00000000-0000-0000-0000-0000000000b2');
insert into public.admins (person_id) values ('10000000-0000-0000-0000-0000000000a1'), ('10000000-0000-0000-0000-0000000000a2');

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

-- ---------- ten an hour for each admin ----------
select t.as_user('00000000-0000-0000-0000-0000000000a1', 'authenticated');
select t.ok('first allowed', public.automatic_email_test_allowed());
select t.ok('up to ten allowed', (select bool_and(public.automatic_email_test_allowed()) from generate_series(2, 10)));
select t.ok('eleventh refused', not public.automatic_email_test_allowed());
select t.ok('cannot read the rows', t.code($$select * from public.automatic_email_test_sends$$) = '42501');
select t.ok('cannot add or clear rows', t.code($$delete from public.automatic_email_test_sends$$) = '42501'
  and t.code($$insert into public.automatic_email_test_sends (person_id) values ('10000000-0000-0000-0000-0000000000a1')$$) = '42501');
reset role;
select t.ok('a refusal is not counted', (select count(*) = 10 from public.automatic_email_test_sends where person_id = '10000000-0000-0000-0000-0000000000a1'));

select t.as_user('00000000-0000-0000-0000-0000000000a2', 'authenticated');
select t.ok('another admin has their own count', public.automatic_email_test_allowed());
reset role;

-- ---------- the hour passes ----------
update public.automatic_email_test_sends set created_at = now() - interval '61 minutes'
where id = (select min(id) from public.automatic_email_test_sends where person_id = '10000000-0000-0000-0000-0000000000a1');
select t.as_user('00000000-0000-0000-0000-0000000000a1', 'authenticated');
select t.ok('allowed again when the oldest is over an hour old', public.automatic_email_test_allowed());
select t.ok('and refused again after it', not public.automatic_email_test_allowed());
reset role;
select t.ok('old rows are dropped', (select count(*) = 10 from public.automatic_email_test_sends where person_id = '10000000-0000-0000-0000-0000000000a1'));

-- ---------- not an admin ----------
select t.as_user('00000000-0000-0000-0000-0000000000b2', 'authenticated');
select t.ok('a non-admin cannot', t.code($$select public.automatic_email_test_allowed()$$) = '42501');
reset role;
set role anon;
select t.ok('anon cannot', t.code($$select public.automatic_email_test_allowed()$$) = '42501');
select t.ok('anon cannot read the rows', t.code($$select * from public.automatic_email_test_sends$$) = '42501');
reset role;
select t.ok('nothing counted for them', (select count(*) = 0 from public.automatic_email_test_sends where person_id = '10000000-0000-0000-0000-0000000000b2'));

-- ---------- conventions ----------
select t.ok('security definer', (select prosecdef from pg_proc where oid = 'public.automatic_email_test_allowed()'::regprocedure));
select t.ok('empty search_path', (select proconfig = array['search_path=""'] from pg_proc where oid = 'public.automatic_email_test_allowed()'::regprocedure));
select t.ok('public cannot run it', not exists (select 1 from pg_proc p, aclexplode(p.proacl) a
  where p.oid = 'public.automatic_email_test_allowed()'::regprocedure and a.grantee = 0));
select t.ok('admins sign in as authenticated', has_function_privilege('authenticated', 'public.automatic_email_test_allowed()', 'execute'));
select t.ok('row level security on', (select relrowsecurity from pg_class where oid = 'public.automatic_email_test_sends'::regclass));

select 'ALL AUTOMATIC EMAIL TEST SEND TESTS PASSED';
