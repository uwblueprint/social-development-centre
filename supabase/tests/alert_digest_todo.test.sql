\set ON_ERROR_STOP 1
-- The digest's To do: supabase/migrations/20261202001300_alert_digest_todo.sql. Each check raises if it fails.

create schema t;
create function t.ok(p_name text, p_ok boolean) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAIL %', p_name; end if;
  raise notice 'ok  %', p_name;
end;
$$;

insert into public.people (id, email, first_name, last_name) values
  ('10000000-0000-0000-0000-0000000000a1', 'suhanya@example.org', 'Suhanya', 'K'),
  ('10000000-0000-0000-0000-0000000000a2', 'sarah@example.org', 'Sarah', 'R'),
  ('10000000-0000-0000-0000-0000000000c1', 'amara@example.org', 'Amara', 'Okafor'),
  ('10000000-0000-0000-0000-0000000000c2', 'nofirst@example.org', null, 'Ellis');
insert into public.people (id, email, deleted_at) values
  ('10000000-0000-0000-0000-0000000000d1', 'deleted-1@deleted.invalid', now());
insert into public.admins (person_id) values
  ('10000000-0000-0000-0000-0000000000a1'), ('10000000-0000-0000-0000-0000000000a2');
insert into public.admin_alert_recipients (type, person_id) values
  ('outboxFailed', '10000000-0000-0000-0000-0000000000a1'),
  ('paymentsStopped', '10000000-0000-0000-0000-0000000000a1'),
  ('paymentUnmatched', '10000000-0000-0000-0000-0000000000a1'),
  ('memberJoins', '10000000-0000-0000-0000-0000000000a1'),
  ('memberJoins', '10000000-0000-0000-0000-0000000000a2');
insert into public.admin_alert_sent (person_id, sent_through) values
  ('10000000-0000-0000-0000-0000000000a1', now() - interval '1 hour'),
  ('10000000-0000-0000-0000-0000000000a2', now() - interval '1 hour');

-- Old and still open, from before the last digest.
select public.notify_admins('outboxFailed', 'outboxFailed:old', '{"count": 2}', now() - interval '3 days');
select public.notify_admins('paymentsStopped', 'paymentsStopped:amara',
  jsonb_build_object('person', public.notification_person('10000000-0000-0000-0000-0000000000c1')), now() - interval '2 days');
select public.notify_admins('paymentsStopped', 'paymentsStopped:nofirst',
  jsonb_build_object('person', public.notification_person('10000000-0000-0000-0000-0000000000c2')), now() - interval '2 days');
select public.notify_admins('paymentsStopped', 'paymentsStopped:deleted',
  jsonb_build_object('person', public.notification_person('10000000-0000-0000-0000-0000000000d1')), now() - interval '2 days');
-- Old, dealt with, and old and not a To do.
select public.notify_admins('paymentUnmatched', 'paymentUnmatched:done', '{"amount": 5000, "paymentId": "p1"}', now() - interval '2 days');
update public.admin_notifications set done_at = now() where group_key = 'paymentUnmatched:done';
select public.notify_admins('memberJoins', 'memberJoins:old',
  jsonb_build_object('person', public.notification_person('10000000-0000-0000-0000-0000000000c1')), now() - interval '2 days');

select t.ok('only old To do open: no digest', (select count(*) = 0 from public.admin_alert_digests()));

-- Something new.
select public.notify_admins('memberJoins', 'memberJoins:new',
  jsonb_build_object('person', public.notification_person('10000000-0000-0000-0000-0000000000c2')), now() - interval '1 minute');

create temp table d as select * from public.admin_alert_digests();
create temp table rows as
  select d.email, r.value as row from d, jsonb_array_elements(d.notifications) r;

select t.ok('a digest for each admin with something new', (select count(*) = 2 from d));
select t.ok('To do still open is listed however old, alongside the new',
  (select array_agg(row ->> 'type' order by row ->> 'occurred_at', row ->> 'id') from rows where email = 'suhanya@example.org')
  = array['outboxFailed', 'paymentsStopped', 'paymentsStopped', 'memberJoins']);
select t.ok('an old To do about a deleted person isn''t repeated',
  (select count(*) = 0 from rows where row -> 'data' -> 'person' ->> 'id' = '10000000-0000-0000-0000-0000000000d1'));
select t.ok('old To do are not new; the join is',
  (select bool_and(not (row ->> 'new')::boolean) from rows where email = 'suhanya@example.org' and row ->> 'type' <> 'memberJoins')
  and (select bool_and((row ->> 'new')::boolean) from rows where row ->> 'type' = 'memberJoins'));
select t.ok('done notifications and old notifications that aren''t To do are left out',
  (select count(*) = 0 from rows where row -> 'data' ->> 'paymentId' = 'p1')
  and (select count(*) = 1 from rows where email = 'suhanya@example.org' and row ->> 'type' = 'memberJoins'));
select t.ok('an admin only gets the To do kinds they''re on',
  (select array_agg(row ->> 'type') from rows where email = 'sarah@example.org') = array['memberJoins']);
select t.ok('payments stopped carries the person''s address and first name',
  (select row -> 'contact' = '{"email": "amara@example.org", "first_name": "Amara"}'::jsonb
   from rows where row -> 'data' -> 'person' ->> 'id' = '10000000-0000-0000-0000-0000000000c1'));
select t.ok('no first name: the address still comes, with a null first name',
  (select row -> 'contact' = '{"email": "nofirst@example.org", "first_name": null}'::jsonb
   from rows where row ->> 'type' = 'paymentsStopped' and row -> 'data' -> 'person' ->> 'id' = '10000000-0000-0000-0000-0000000000c2'));
select public.notify_admins('paymentsStopped', 'paymentsStopped:deleted-new',
  jsonb_build_object('person', public.notification_person('10000000-0000-0000-0000-0000000000d1')), now() - interval '30 seconds');
select t.ok('a new one about a deleted person is listed once, with no address to email',
  (select count(*) = 1 and bool_and(not (r.value ? 'contact'))
   from public.admin_alert_digests() d, jsonb_array_elements(d.notifications) r
   where r.value -> 'data' -> 'person' ->> 'id' = '10000000-0000-0000-0000-0000000000d1'));
update public.admin_notifications set done_at = now() where group_key = 'paymentsStopped:deleted-new';
select t.ok('only payments stopped carries an address',
  (select count(*) = 0 from rows where row ->> 'type' <> 'paymentsStopped' and row ? 'contact'));
select t.ok('since is the last digest; through is the newest new notification, not an old To do',
  (select since = (select sent_through from public.admin_alert_sent where person_id = d.person_id)
     and through = (select occurred_at from public.admin_notifications where group_key = 'memberJoins:new')
   from d where email = 'suhanya@example.org'));

select public.record_admin_alert_sent(person_id, through) from d;
select t.ok('once recorded, the still-open To do alone sends nothing', (select count(*) = 0 from public.admin_alert_digests()));

-- A new To do is new by itself.
select public.notify_admins('paymentUnmatched', 'paymentUnmatched:new', '{"amount": 2500, "paymentId": "p2"}', now() - interval '1 second');
select t.ok('a new To do sends to whoever is on it, with the other open To do',
  (select count(*) = 1 and min(email) = 'suhanya@example.org' and min(jsonb_array_length(notifications)) = 4
   from public.admin_alert_digests()));

select t.ok('the public can''t run it', not has_function_privilege('public', 'public.admin_alert_digests()', 'execute'));
select t.ok('anon can''t run it', not has_function_privilege('anon', 'public.admin_alert_digests()', 'execute'));
select t.ok('signed-in users can''t run it', not has_function_privilege('authenticated', 'public.admin_alert_digests()', 'execute'));
select t.ok('the daily run can', has_function_privilege('service_role', 'public.admin_alert_digests()', 'execute'));

\echo ALL ALERT DIGEST TODO TESTS PASSED
