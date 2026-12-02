\set ON_ERROR_STOP 1
-- Publishing a join email with 2,000 members, and the daily run with what it queues:
-- supabase/migrations/20261202001900_queue_for_current_members.sql. Prints the timings.
create schema t;
create function t.ok(label text, ok boolean) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'FAIL %', label; end if;
  raise notice 'ok  %', label;
end $$;
create or replace function public.is_admin() returns boolean language sql stable as $$ select true $$;
create function t.draft(p_name text, p_amount integer, p_unit text) returns uuid language plpgsql as $$
declare id uuid := public.create_automatic_email();
begin
  perform public.save_automatic_email(id, jsonb_build_object(
    'name', p_name, 'trigger', 'join_any', 'delay_amount', p_amount, 'delay_unit', p_unit, 'subject', 'Hello',
    'body', '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Hi"}]}]}'::jsonb));
  return id;
end $$;
create function t.ms(p_sql text) returns numeric language plpgsql as $$
declare started timestamptz := clock_timestamp();
begin
  execute p_sql;
  return round(extract(epoch from clock_timestamp() - started) * 1000, 1);
end $$;
create temp table timing (label text primary key, ms numeric);
create temp table ids (name text primary key, id uuid);

insert into public.people (email, first_name)
select 'v' || i || '@example.org', 'V' || i from generate_series(1, 2000) i;
insert into public.memberships (person_id, joined_at)
select p.id, now() - (i % 730) * interval '1 day'
from generate_series(1, 2000) i join public.people p on p.email = 'v' || i || '@example.org';

-- What a normal day's run has to do: 100 people who joined today, due for a welcome.
insert into ids values ('welcome', t.draft('Welcome', 0, 'days'));
select public.publish_automatic_email((select id from ids where name = 'welcome'));
insert into public.people (email, first_name) select 'n' || i || '@example.org', 'N' || i from generate_series(1, 100) i;
insert into public.memberships (person_id) select id from public.people where email ~ '^n[0-9]+@example\.org$';
select t.ok('fixture: 100 welcomes due today', (select count(*) from public.email_occurrences) = 100);

insert into timing select 'outbox_upcoming (5 years) before', t.ms('select count(*) from public.outbox_upcoming(1861)');
insert into timing select 'prepare_due_sends before', t.ms('select public.prepare_due_sends()');
delete from public.email_sends;
update public.email_occurrences set status = 'pending', resolved_at = null;

insert into ids values ('renewal', t.draft('Renewal reminder', 11, 'months'));
insert into timing select 'publish 11 months, 2,100 members', t.ms(format('select public.publish_automatic_email(%L)', (select id from ids where name = 'renewal')));
select t.ok('queued for everyone whose 11 months are still to come',
  (select count(*) from public.email_occurrences o join public.memberships m on m.person_id = o.person_id
   where o.automatic_email_id = (select id from ids where name = 'renewal'))
  = (select count(*) from public.memberships m
     where public.automatic_email_due_on(11, 'months', m.joined_at) > public.toronto_today()));
select public.unpublish_automatic_email((select id from ids where name = 'renewal'));
insert into timing select 'publish again (all already queued)', t.ms(format('select public.publish_automatic_email(%L)', (select id from ids where name = 'renewal')));

insert into timing select 'outbox_upcoming (5 years) after', t.ms('select count(*) from public.outbox_upcoming(1861)');
insert into timing select 'prepare_due_sends after', t.ms('select public.prepare_due_sends()');
select t.ok('the run still made the 100 welcomes', (select count(*) from public.email_sends where status = 'sending') = 100);

do $$
declare r record;
begin
  for r in select label, ms from timing order by label loop
    raise notice 'ok  timing: % = % ms', r.label, r.ms;
  end loop;
  raise notice 'ok  timing: % occurrences in all', (select count(*) from public.email_occurrences);
end $$;
select t.ok('publishing takes under 2 seconds', (select ms from timing where label = 'publish 11 months, 2,100 members') < 2000);
select t.ok('the daily run is not materially slower (under 2x + 50 ms)',
  (select ms from timing where label = 'prepare_due_sends after')
  < 2 * (select ms from timing where label = 'prepare_due_sends before') + 50);

select 'ALL QUEUE FOR CURRENT MEMBERS VOLUME TESTS PASSED';
