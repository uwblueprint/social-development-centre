\set ON_ERROR_STOP 1
-- Trashing an automatic email twice is a success; an id that never existed is still an error:
-- supabase/migrations/20261202001400_trash_twice.sql. Every check raises on failure.
create schema t;
create function t.eq(label text, got anyelement, want anyelement) returns void language plpgsql as $$
begin
  if got is distinct from want then raise exception 'FAIL %: got %, want %', label, got, want; end if;
  raise notice 'ok  %', label;
end $$;
create function t.trash(p_id uuid) returns text language plpgsql as $$
begin
  perform public.trash_automatic_email(p_id);
  return 'done';
exception when others then
  return sqlstate;
end $$;

create or replace function public.is_admin() returns boolean language sql stable as $$ select true $$;

create temp table ids (id uuid);
insert into ids values (public.create_automatic_email());
\set e '(select id from ids)'

select t.eq('first trash', t.trash(:e), 'done');
select t.eq('in trash', (select state from public.automatic_emails where id = :e), 'trash');
select t.eq('second trash is done too', t.trash(:e), 'done');
select t.eq('still in trash', (select state from public.automatic_emails where id = :e), 'trash');
select t.eq('an id that never existed', t.trash(gen_random_uuid()), '55000');

create or replace function public.is_admin() returns boolean language sql stable as $$ select false $$;
select t.eq('not an admin, already trashed', t.trash(:e), '42501');

select t.eq('security definer', (select prosecdef from pg_proc where oid = 'public.trash_automatic_email(uuid)'::regprocedure), true);
select t.eq('search_path', (select proconfig from pg_proc where oid = 'public.trash_automatic_email(uuid)'::regprocedure), array['search_path=""']);
select t.eq('anon cannot run it', has_function_privilege('anon', 'public.trash_automatic_email(uuid)', 'execute'), false);
select t.eq('public cannot run it', (select bool_or(a.grantee = 0) from pg_proc p, aclexplode(p.proacl) a
  where p.oid = 'public.trash_automatic_email(uuid)'::regprocedure), false);
select t.eq('admins sign in as authenticated', has_function_privilege('authenticated', 'public.trash_automatic_email(uuid)', 'execute'), true);

do $$ begin raise notice 'ALL TRASH TWICE TESTS PASSED'; end $$;
