-- Tests for 20261202000100_sign_in_link_limit.sql. Each check raises if it fails.

create schema t;
create function t.ok(p_name text, p_ok boolean) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAIL %', p_name; end if;
  raise notice 'ok  %', p_name;
end;
$$;
create function t.refused(p_sql text) returns boolean language plpgsql as $$
begin
  execute p_sql;
  return false;
exception when others then
  return sqlstate = '42501';
end;
$$;
grant usage on schema t to public;
grant execute on all functions in schema t to public;

-- ---------- five an hour for each address ----------
select t.ok('first link allowed', public.sign_in_link_allowed(' Admin@Example.org '));
select t.ok('saved trimmed and lowercased', (select count(*) = 1 from public.sign_in_link_requests where email = 'admin@example.org'));
select public.sign_in_link_allowed('admin@example.org') from generate_series(1, 3);
select t.ok('fifth allowed', public.sign_in_link_allowed('admin@example.org'));
select t.ok('sixth refused', not public.sign_in_link_allowed('admin@example.org'));
select t.ok('same address in other letters refused too', not public.sign_in_link_allowed('ADMIN@example.org'));
select t.ok('a refusal is not counted', (select count(*) = 5 from public.sign_in_link_requests where email = 'admin@example.org'));
select t.ok('another address has its own count', public.sign_in_link_allowed('other@example.org'));

-- ---------- the hour passes ----------
update public.sign_in_link_requests set created_at = now() - interval '61 minutes'
where id = (select min(id) from public.sign_in_link_requests where email = 'admin@example.org');
select t.ok('allowed again when the oldest is over an hour old', public.sign_in_link_allowed('admin@example.org'));
select t.ok('and refused again after it', not public.sign_in_link_allowed('admin@example.org'));
select t.ok('old rows are dropped', (select count(*) = 5 from public.sign_in_link_requests where email = 'admin@example.org'));
update public.sign_in_link_requests set created_at = now() - interval '2 hours' where email = 'admin@example.org';
select t.ok('a full five again later', (select bool_and(public.sign_in_link_allowed('admin@example.org')) from generate_series(1, 5))
  and not public.sign_in_link_allowed('admin@example.org'));

-- ---------- bad input ----------
select t.ok('no address: refused, nothing saved', not public.sign_in_link_allowed(null) and not public.sign_in_link_allowed('  ')
  and not public.sign_in_link_allowed(repeat('a', 255))
  and (select count(*) = 6 from public.sign_in_link_requests));

-- ---------- permissions: the server only ----------
set role anon;
select t.ok('anon cannot call it', t.refused($$select public.sign_in_link_allowed('admin@example.org')$$));
select t.ok('anon cannot read or add rows', (select count(*) = 0 from public.sign_in_link_requests)
  and t.refused($$insert into public.sign_in_link_requests (email) values ('x@example.org')$$));
reset role;
set role authenticated;
select t.ok('signed-in cannot call it', t.refused($$select public.sign_in_link_allowed('admin@example.org')$$));
select t.ok('signed-in cannot read or add rows', (select count(*) = 0 from public.sign_in_link_requests)
  and t.refused($$insert into public.sign_in_link_requests (email) values ('x@example.org')$$));
reset role;
set role service_role;
select t.ok('the server can', public.sign_in_link_allowed('server@example.org'));
reset role;

select 'ALL SIGN-IN LINK LIMIT TESTS PASSED';
