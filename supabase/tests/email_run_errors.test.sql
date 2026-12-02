\set ON_ERROR_STOP 1
-- fail_email_run records a run that stopped without marking it finished:
-- supabase/migrations/20261202001810_email_run_errors.sql. Every check raises on failure.
create schema t;
create function t.eq(label text, got anyelement, want anyelement) returns void language plpgsql as $$
begin
  if got is distinct from want then raise exception 'FAIL %: got %, want %', label, got, want; end if;
  raise notice 'ok  %', label;
end $$;
-- What the Outbox asks (src/features/outbox/queries.ts): has today's run finished?
create function t.outbox_after_send() returns boolean language sql as $$
  select exists (select 1 from public.email_runs where run_on = public.toronto_today() and finished_at is not null) $$;

select t.eq('anon cannot record a failed run',
  has_function_privilege('anon', 'public.fail_email_run(bigint, text, integer, integer, integer)', 'execute'), false);
select t.eq('authenticated cannot record a failed run',
  has_function_privilege('authenticated', 'public.fail_email_run(bigint, text, integer, integer, integer)', 'execute'), false);
select t.eq('service_role can',
  has_function_privilege('service_role', 'public.fail_email_run(bigint, text, integer, integer, integer)', 'execute'), true);
select t.eq('no grant to public', (select count(*) from pg_proc p, aclexplode(p.proacl) a
  where p.oid = 'public.fail_email_run(bigint, text, integer, integer, integer)'::regprocedure and a.grantee = 0), 0::bigint);
select t.eq('finish_email_run still closed to authenticated',
  has_function_privilege('authenticated', 'public.finish_email_run(bigint, integer, integer, integer)', 'execute'), false);

create temp table runs (name text primary key, id bigint);
insert into runs values ('early', public.start_email_run(false));
select public.fail_email_run((select id from runs where name = 'early'), 'prepare_due_sends failed: boom');
select t.eq('a run that stopped before sending keeps its error',
  (select error from public.email_runs where id = (select id from runs where name = 'early')), 'prepare_due_sends failed: boom');
select t.eq('with no ready count and nothing sent', (select (ready, sent, failed)::text from public.email_runs
  where id = (select id from runs where name = 'early')), '(,0,0)');
select t.eq('and is not finished', (select finished_at from public.email_runs where id = (select id from runs where name = 'early')), null::timestamptz);
select t.eq('so the Outbox does not treat today''s emails as gone', t.outbox_after_send(), false);

insert into runs values ('midway', public.start_email_run(true));
select public.fail_email_run((select id from runs where name = 'midway'), 'stopped: record_send_result failed', 12, 4, 1);
select t.eq('a run that stopped midway keeps what it sent', (select (ready, sent, failed, forced)::text from public.email_runs
  where id = (select id from runs where name = 'midway')), '(12,4,1,t)');
select t.eq('still not finished', t.outbox_after_send(), false);

insert into runs values ('ok', public.start_email_run(false));
select public.finish_email_run((select id from runs where name = 'ok'), 3, 3, 0);
select t.eq('a run that finished is finished, with no error', (select (finished_at is not null, error)::text from public.email_runs
  where id = (select id from runs where name = 'ok')), '(t,)');
select t.eq('and the Outbox treats today''s emails as gone', t.outbox_after_send(), true);
select public.fail_email_run((select id from runs where name = 'ok'), 'late');
select t.eq('a finished run is never marked failed afterwards',
  (select error from public.email_runs where id = (select id from runs where name = 'ok')), null::text);

do $$ begin raise notice 'ALL EMAIL RUN ERRORS TESTS PASSED'; end $$;
