-- A daily run that stopped early (a database read failing, or sends that couldn't be recorded) left its email_runs
-- row as if it were still going. fail_email_run records why it stopped and what it sent before that. It leaves
-- finished_at empty on purpose: the Outbox reads a finished run today as today's emails having gone out.
--
-- No data changes when it's applied. Safe to run as is on sdc-dev and production.

alter table public.email_runs add column error text;

create function public.fail_email_run(
  p_id bigint, p_error text, p_ready integer default null, p_sent integer default 0, p_failed integer default 0
)
returns void
language sql security definer set search_path = ''
as $$
  update public.email_runs
  set error = left(coalesce(p_error, 'Stopped'), 1000), ready = p_ready, sent = p_sent, failed = p_failed
  where id = p_id and finished_at is null
$$;

revoke execute on function public.fail_email_run(bigint, text, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.fail_email_run(bigint, text, integer, integer, integer) to service_role;
