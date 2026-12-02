\set ON_ERROR_STOP 1
-- memberships.ends_at follows PayPal's next billing date and never moves back:
-- supabase/migrations/20261202001500_renew_membership.sql. Every check raises on failure.
create schema t;
create function t.eq(label text, got anyelement, want anyelement) returns void language plpgsql as $$
begin
  if got is distinct from want then raise exception 'FAIL %: got %, want %', label, got, want; end if;
  raise notice 'ok  %', label;
end $$;
create function t.ends(p_email text) returns date language sql as $$
  select m.ends_at from public.memberships m join public.people p on p.id = m.person_id where p.email = p_email $$;
create function t.refused(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'allowed';
exception when others then
  return sqlstate;
end $$;
grant usage on schema t to public;
grant execute on all functions in schema t to public;

insert into public.people (id, email, first_name) values
  ('10000000-0000-0000-0000-000000000001', 'paypal@example.org', 'Pat'),
  ('10000000-0000-0000-0000-000000000002', 'nomember@example.org', 'Nora');
insert into public.memberships (person_id, ends_at) values ('10000000-0000-0000-0000-000000000001', '2027-03-01');
\set pat '''10000000-0000-0000-0000-000000000001'''

select public.renew_membership(:pat, '2028-03-01');
select t.eq('moves forward', t.ends('paypal@example.org'), '2028-03-01'::date);
select public.renew_membership(:pat, '2027-06-01');
select t.eq('never moves back', t.ends('paypal@example.org'), '2028-03-01'::date);
select public.renew_membership(:pat, null);
select t.eq('no date, no change', t.ends('paypal@example.org'), '2028-03-01'::date);
select public.renew_membership('10000000-0000-0000-0000-000000000002', '2030-01-01');
select t.eq('not a member: nothing made', (select count(*) from public.memberships where person_id = '10000000-0000-0000-0000-000000000002'), 0::bigint);

-- complete_join: the first payment sets it from the next billing time, on Toronto's calendar.
select public.begin_join('I-NEW', 'P-GOLD', (select id from public.tiers where name = 'Gold'), 'Nia', 'New', 'new@example.org');
select t.eq('joined', public.complete_join('I-NEW', '2028-06-02 03:30+00'), 'joined');
select t.eq('ends on the Toronto date of the next billing', t.ends('new@example.org'), '2028-06-01'::date);
select t.eq('a repeat with a later time changes nothing', public.complete_join('I-NEW', '2029-01-01 00:00+00'), 'done');
select t.eq('still the first date', t.ends('new@example.org'), '2028-06-01'::date);

select public.begin_join('I-NOTIME', 'P-GOLD', (select id from public.tiers where name = 'Gold'), 'Ola', 'Old', 'notime@example.org');
select t.eq('joined without a billing time', public.complete_join('I-NOTIME'), 'joined');
select t.eq('keeps the default: join date plus 12 months', t.ends('notime@example.org'),
  ((now() at time zone 'America/Toronto')::date + interval '12 months')::date);

-- An existing member whose end date is later than PayPal's next billing keeps it.
insert into public.people (email, first_name) values ('cash@example.org', 'Cam');
insert into public.memberships (person_id, ends_at) select id, '2031-01-01' from public.people where email = 'cash@example.org';
select public.begin_join('I-CASH', 'P-GOLD', (select id from public.tiers where name = 'Gold'), 'Cam', 'Cash', 'cash@example.org');
select t.eq('existing member joins', public.complete_join('I-CASH', '2027-12-02 15:00+00'), 'joined');
select t.eq('a later end date is kept', t.ends('cash@example.org'), '2031-01-01'::date);

-- Server only.
select t.eq('security definer', (select prosecdef from pg_proc where oid = 'public.renew_membership(uuid, date)'::regprocedure), true);
select t.eq('search_path', (select proconfig from pg_proc where oid = 'public.renew_membership(uuid, date)'::regprocedure), array['search_path=""']);
select t.eq('public cannot run it', (select coalesce(bool_or(a.grantee = 0), false) from pg_proc p, aclexplode(p.proacl) a
  where p.oid = 'public.renew_membership(uuid, date)'::regprocedure), false);
select t.eq('complete_join: public still cannot run it', (select coalesce(bool_or(a.grantee = 0), false) from pg_proc p, aclexplode(p.proacl) a
  where p.oid = 'public.complete_join(text, timestamptz)'::regprocedure), false);
set role anon;
select t.eq('anon: renew_membership', t.refused($$select public.renew_membership('10000000-0000-0000-0000-000000000001', '2040-01-01')$$), '42501');
reset role;
set role authenticated;
select t.eq('signed in: renew_membership', t.refused($$select public.renew_membership('10000000-0000-0000-0000-000000000001', '2040-01-01')$$), '42501');
select t.eq('signed in: complete_join', t.refused($$select public.complete_join('I-NEW')$$), '42501');
reset role;
set role service_role;
select t.eq('server: renew_membership', t.refused($$select public.renew_membership('10000000-0000-0000-0000-000000000001', '2029-03-01')$$), 'allowed');
reset role;
select t.eq('the server moved it', t.ends('paypal@example.org'), '2029-03-01'::date);

do $$ begin raise notice 'ALL RENEW MEMBERSHIP TESTS PASSED'; end $$;
