\set ON_ERROR_STOP 1
-- Publishing a join email queues it for current members whose date is still to come:
-- supabase/migrations/20261202001900_queue_for_current_members.sql. Every check raises on failure.
create extension dblink;
create schema t;
create function t.eq(label text, got anyelement, want anyelement) returns void language plpgsql as $$
begin
  if got is distinct from want then raise exception 'FAIL %: got %, want %', label, got, want; end if;
  raise notice 'ok  %', label;
end $$;

create or replace function public.is_admin() returns boolean language sql stable as $$ select true $$;

create function t.at(p_day date) returns timestamptz language sql as $$
  select (p_day + time '12:00') at time zone 'America/Toronto' $$;
create function t.today() returns date language sql as $$ select public.toronto_today() $$;
create function t.p(p_name text) returns uuid language sql as $$
  select id from public.people where first_name = p_name $$;
create function t.member(p_name text, p_joined timestamptz, p_join_emails boolean default true) returns uuid
language plpgsql as $$
declare id uuid;
begin
  insert into public.people (email, first_name) values (lower(p_name) || '@example.org', p_name) returning people.id into id;
  insert into public.memberships (person_id, joined_at, join_emails) values (id, p_joined, p_join_emails);
  return id;
end $$;
create function t.draft(p_name text, p_trigger text, p_amount integer, p_unit text, p_extra jsonb default '{}')
returns uuid language plpgsql as $$
declare id uuid := public.create_automatic_email();
begin
  perform public.save_automatic_email(id, jsonb_build_object(
    'name', p_name, 'trigger', p_trigger, 'delay_amount', p_amount, 'delay_unit', p_unit, 'subject', 'Hello',
    'body', '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Hi"}]}]}'::jsonb) || p_extra);
  return id;
end $$;
create function t.publish(p_id uuid) returns uuid language plpgsql as $$
begin
  if cardinality(public.publish_automatic_email(p_id)) > 0 then raise exception 'publish blocked'; end if;
  return p_id;
end $$;
create function t.queued(p_email uuid, p_status text default 'pending') returns text language sql as $$
  select coalesce(string_agg(p.first_name, ',' order by p.first_name collate "C"), '')
  from public.email_occurrences o join public.people p on p.id = o.person_id
  where o.automatic_email_id = p_email and o.status = p_status $$;
create function t.n(p_email uuid, p_name text) returns bigint language sql as $$
  select count(*) from public.email_occurrences where automatic_email_id = p_email and person_id = t.p(p_name) $$;
create function t.total(p_email uuid) returns bigint language sql as $$
  select count(*) from public.email_occurrences where automatic_email_id = p_email $$;
create function t.outbox(p_email uuid) returns text language sql as $$
  select coalesce(string_agg(split_part(email, '@', 1), ',' order by split_part(email, '@', 1) collate "C"), '')
  from public.outbox_upcoming(2000) where automatic_email_id = p_email $$;
create function t.outcome(p_email uuid, p_name text) returns text language sql as $$
  select coalesce((select string_agg(status || coalesce('/' || not_sent_reason, ''), ';') from public.email_sends
                   where person_id = t.p(p_name) and automatic_email_id = p_email), 'no row') $$;
create function t.raises(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'no error';
exception when others then
  return sqlstate;
end $$;
create temp table conn_pid (conn text primary key, pid integer);
create function t.connect(p_conn text) returns void language plpgsql as $$
begin
  perform dblink_connect(p_conn, format('host=127.0.0.1 port=%s dbname=%s user=postgres', current_setting('port'), current_database()));
  insert into conn_pid select p_conn, x.pid from dblink(p_conn, 'select pg_backend_pid()') as x(pid integer);
end $$;
create function t.waiting(p_conn text) returns boolean language plpgsql as $$
declare backend integer := (select pid from conn_pid where conn = p_conn);
begin
  for i in 1..50 loop
    if exists (select 1 from pg_stat_activity a where a.pid = backend and a.wait_event_type = 'Lock') then return true; end if;
    perform pg_sleep(0.1);
  end loop;
  return false;
end $$;

-- ---------- access ----------
select t.eq('anon cannot run the back-fill',
  has_function_privilege('anon', 'public.queue_member_join_occurrences(uuid)', 'execute'), false);
select t.eq('authenticated cannot run the back-fill',
  has_function_privilege('authenticated', 'public.queue_member_join_occurrences(uuid)', 'execute'), false);
select t.eq('no grant to public on the back-fill', (select count(*) from pg_proc p, aclexplode(p.proacl) a
  where p.oid = 'public.queue_member_join_occurrences(uuid)'::regprocedure and a.grantee = 0), 0::bigint);
select t.eq('back-fill is security definer with an empty search_path',
  (select prosecdef and proconfig = array['search_path=""'] from pg_proc
   where oid = 'public.queue_member_join_occurrences(uuid)'::regprocedure), true);
select t.eq('anon still cannot publish',
  has_function_privilege('anon', 'public.publish_automatic_email(uuid)', 'execute'), false);
select t.eq('authenticated can still publish',
  has_function_privilege('authenticated', 'public.publish_automatic_email(uuid)', 'execute'), true);
select t.eq('no grant to public on publish', (select count(*) from pg_proc p, aclexplode(p.proacl) a
  where p.oid = 'public.publish_automatic_email(uuid)'::regprocedure and a.grantee = 0), 0::bigint);
select t.eq('publish is security definer with an empty search_path',
  (select prosecdef and proconfig = array['search_path=""'] from pg_proc
   where oid = 'public.publish_automatic_email(uuid)'::regprocedure), true);

-- ---------- fixture: members before anything is published ----------
create temp table ids (name text primary key, id uuid);
insert into ids values ('X', public.create_tag('Housing')), ('Y', public.create_tag('Staff'));

select t.member('Mon1', now() - interval '1 month');
select t.member('Mon10', now() - interval '10 months');
select t.member('Mon11', t.at((t.today() - interval '11 months')::date));
select t.member('Mon12', now() - interval '12 months');
select t.member('Former', now() - interval '1 month');
select public.end_membership(t.p('Former'), 'admin');
select t.member('Today', now());
select t.member('Yday', t.at(t.today() - 1));
select t.member('Imp', now(), false);
select t.member('Imppast', now() - interval '10 months', false);
select t.member('Unsub', now() - interval '1 month');
select public.unsubscribe_member(t.p('Unsub'));
select t.member('Bounce', now() - interval '1 month');
update public.people set bounced_at = now() where first_name = 'Bounce';
select t.member('Xtag', now() - interval '1 month');
select t.member('Ytag', now() - interval '1 month');
select public.tag_members((select id from ids where name = 'X'), array[t.p('Xtag'), t.p('Ytag')]);
select public.tag_members((select id from ids where name = 'Y'), array[t.p('Ytag')]);
select t.member('Ref', now() - interval '1 month');
insert into public.referrals (referrer_id, referred_email, referred_id) values (t.p('Mon12'), 'ref@example.org', t.p('Ref'));
select t.member('Gone', now() - interval '1 month');
select public.delete_people(array[t.p('Gone')]);
select t.member('Lategone', now() - interval '1 month');

select t.eq('fixture: Mon11''s date is today',
  public.automatic_email_due_on(11, 'months', (select joined_at from public.memberships where person_id = t.p('Mon11'))), t.today());
select t.eq('fixture: nothing queued yet', (select count(*) from public.email_occurrences), 0::bigint);

-- ---------- "11 months after joining" ----------
insert into ids values ('e11', t.draft('Renewal reminder', 'join_any', 11, 'months'));
\set e11 '(select id from ids where name = ''e11'')'
select id as e11_id from ids where name = 'e11' \gset
set role authenticated;
select public.publish_automatic_email(:'e11_id') as e11_blockers \gset
reset role;
select t.eq('published as an admin, nothing missing', :'e11_blockers'::text, '{}'::text);

select t.eq('queued for current members whose date is after today',
  t.queued(:e11), 'Bounce,Lategone,Mon1,Mon10,Ref,Today,Unsub,Xtag,Yday,Ytag');
select t.eq('not someone whose date is today, has passed, who left, or who was added with join emails off',
  (select count(*) from public.email_occurrences
   where automatic_email_id = :e11 and person_id in (t.p('Mon11'), t.p('Mon12'), t.p('Former'), t.p('Imp'), t.p('Imppast'))),
  0::bigint);
select t.eq('as if queued at their join: key, trigger, event_at, due date, not missed',
  (select count(*) from public.email_occurrences o join public.memberships m on m.person_id = o.person_id
   where o.automatic_email_id = :e11
     and o.key = 'join:' || m.person_id || ':' || extract(epoch from m.joined_at)
     and o.trigger = 'join_any' and o.event_at = m.joined_at and o.context = '{}'::jsonb
     and o.due_on = public.automatic_email_due_on(11, 'months', m.joined_at)
     and o.due_on > t.today() and not o.missed and o.status = 'pending'),
  10::bigint);
select t.eq('Mon10 is due in about a month',
  (select due_on - t.today() between 28 and 31 from public.email_occurrences where automatic_email_id = :e11 and person_id = t.p('Mon10')),
  true);
select t.eq('today''s run sends none of them', public.prepare_due_sends(), 0);
select t.eq('and records nothing', (select count(*) from public.email_sends where automatic_email_id = :e11), 0::bigint);
select t.eq('Outbox: everyone queued who can be emailed', t.outbox(:e11), 'lategone,mon1,mon10,ref,today,xtag,yday,ytag');

-- ---------- zero and one day ----------
insert into ids values ('e0', t.publish(t.draft('Welcome', 'join_any', 0, 'days')));
insert into ids values ('e1', t.publish(t.draft('Day after', 'join_any', 1, 'days')));
\set e0 '(select id from ids where name = ''e0'')'
\set e1 '(select id from ids where name = ''e1'')'
select t.eq('a welcome with no delay queues no existing member', t.total(:e0), 0::bigint);
select t.eq('a one-day email: only someone who joined today', t.queued(:e1), 'Today');
select t.eq('due tomorrow', (select due_on from public.email_occurrences where automatic_email_id = :e1), t.today() + 1);

-- ---------- someone who joins after publishing ----------
select t.member('Trig', now());
select t.eq('a new member gets the 11-month email once, from the join trigger', t.n(:e11, 'Trig'), 1::bigint);
select t.eq('and the welcome once', t.n(:e0, 'Trig'), 1::bigint);

-- ---------- unpublish, publish again, publish twice ----------
select public.unpublish_automatic_email(:e11);
select t.eq('unpublished: everyone paused', t.queued(:e11, 'paused'), 'Bounce,Lategone,Mon1,Mon10,Ref,Today,Trig,Unsub,Xtag,Yday,Ytag');
select t.member('While', now());
select t.eq('someone who joins while it''s unpublished isn''t queued yet', t.n(:e11, 'While'), 0::bigint);
select t.publish(:e11);
select t.eq('published again: everyone back, plus who joined meanwhile',
  t.queued(:e11), 'Bounce,Lategone,Mon1,Mon10,Ref,Today,Trig,Unsub,While,Xtag,Yday,Ytag');
select t.eq('one occurrence per person, including the one the join trigger made',
  (select max(c) from (select count(*) c from public.email_occurrences where automatic_email_id = :e11 group by person_id) x), 1::bigint);
select t.eq('publishing a published email is refused', t.raises(format('select public.publish_automatic_email(%L)', :e11)), '55000');
select t.eq('and queues nothing', t.total(:e11), 12::bigint);
select public.unpublish_automatic_email(:e11);
select t.publish(:e11);
select public.unpublish_automatic_email(:e11);
select t.publish(:e11);
select t.eq('three rounds later, still one each', t.total(:e11), 12::bigint);

-- ---------- someone whose send already went ----------
select public.prepare_due_sends(public.automatic_email_due_on(11, 'months', now() - interval '10 months'));
select t.eq('Mon10''s day: sending', t.outcome(:e11, 'Mon10'), 'sending');
select public.record_send_result((select id from public.email_sends where automatic_email_id = :e11 and person_id = t.p('Mon10')), 'm1', null);
select t.eq('sent', t.outcome(:e11, 'Mon10'), 'sent');
select public.unpublish_automatic_email(:e11);
select t.publish(:e11);
select t.eq('published again: not queued again', t.n(:e11, 'Mon10'), 1::bigint);
select t.eq('its occurrence stays resolved',
  (select status from public.email_occurrences where automatic_email_id = :e11 and person_id = t.p('Mon10')), 'resolved');
select t.eq('the one-day email went out too (its day was passed by that run)', t.outcome(:e1, 'Today'), 'sending');

-- ---------- join emails off ----------
select public.add_members('[{"email": "impnew@example.org", "full_name": "Impnew"}]'::jsonb, null, false);
select public.add_member('impold@example.org', 'Impold', now() - interval '10 months', false);
select public.add_members('[{"email": "addnew@example.org", "full_name": "Addnew"}]'::jsonb, null, true);
select t.eq('imported after publishing (joined today, join emails off): nothing',
  (select count(*) from public.email_occurrences o join public.people p on p.id = o.person_id where p.email = 'impnew@example.org'), 0::bigint);
select t.eq('added with a past date and join emails off: nothing',
  (select count(*) from public.email_occurrences o join public.people p on p.id = o.person_id where p.email = 'impold@example.org'), 0::bigint);
select t.eq('added with join emails on: the 11-month, welcome and one-day emails',
  (select count(*) from public.email_occurrences o join public.people p on p.id = o.person_id where p.email = 'addnew@example.org'), 3::bigint);
select public.unpublish_automatic_email(:e11);
select t.publish(:e11);
select t.eq('publishing again still leaves out everyone added with join emails off',
  (select count(*) from public.email_occurrences o join public.memberships m on m.person_id = o.person_id
   where o.automatic_email_id = :e11 and not m.join_emails), 0::bigint);

-- ---------- conditions, unsubscribes, referrals, review ----------
insert into ids values
  ('cnd', t.publish(t.draft('Housing renewal', 'join_any', 11, 'months', jsonb_build_object('conditions', jsonb_build_object(
    'version', 2, 'only', jsonb_build_array((select id from ids where name = 'X')),
    'never', jsonb_build_array((select id from ids where name = 'Y')), 'joined', jsonb_build_object('op', 'any')))))),
  ('legal', t.publish(t.draft('Legal renewal', 'join_any', 11, 'months', '{"send_to_unsubscribed": true}'))),
  ('ref', t.publish(t.draft('Referred renewal', 'join_referral', 11, 'months'))),
  ('noref', t.publish(t.draft('Unreferred renewal', 'join_no_referral', 11, 'months'))),
  ('rev', t.publish(t.draft('Reviewed renewal', 'join_any', 11, 'months', '{"mode": "review", "alert_enabled": false}')));
\set cnd '(select id from ids where name = ''cnd'')'
\set legal '(select id from ids where name = ''legal'')'
\set ref '(select id from ids where name = ''ref'')'
\set noref '(select id from ids where name = ''noref'')'
\set rev '(select id from ids where name = ''rev'')'

select t.eq('conditions don''t schedule: the same people are queued',
  t.queued(:cnd), 'Addnew,Bounce,Lategone,Mon1,Mon10,Ref,Today,Trig,Unsub,While,Xtag,Yday,Ytag');
select t.eq('Outbox: tag and exclude tag apply', t.outbox(:cnd), 'xtag');
select t.eq('Outbox: send to unsubscribed reaches Unsub, not Bounce', t.outbox(:legal),
  'addnew,lategone,mon1,mon10,ref,today,trig,unsub,while,xtag,yday,ytag');
select t.eq('Outbox: through a referral, only Ref', t.outbox(:ref), 'ref');
select t.eq('Outbox: without a referral, everyone else', t.outbox(:noref),
  'addnew,lategone,mon1,mon10,today,trig,while,xtag,yday,ytag');
select t.eq('Outbox: review mode waits for review',
  (select string_agg(distinct status, ',') from public.outbox_upcoming(2000) where automatic_email_id = :rev), 'waiting_review');

select public.delete_people(array[t.p('Lategone')]);
select t.eq('a deleted person''s occurrences go', (select count(*) from public.email_occurrences where person_id = t.p('Lategone')), 0::bigint);

select public.approve_send((select id from public.email_occurrences where automatic_email_id = :rev and person_id = t.p('Mon1')), t.p('Mon1'));
select public.prepare_due_sends((t.today() + interval '11 months')::date);

select t.eq('send day, plain: Mon1', t.outcome(:e11, 'Mon1'), 'sending');
select t.eq('send day, plain: Unsub', t.outcome(:e11, 'Unsub'), 'not_sent/unsubscribed');
select t.eq('send day, plain: Bounce', t.outcome(:e11, 'Bounce'), 'not_sent/bounced');
select t.eq('send day, plain: Mon10 not again', t.outcome(:e11, 'Mon10'), 'sent');
select t.eq('send day, conditions: Xtag', t.outcome(:cnd, 'Xtag'), 'sending');
select t.eq('send day, conditions: Ytag excluded', t.outcome(:cnd, 'Ytag'), 'not_sent/no_longer_matched');
select t.eq('send day, conditions: Mon1 without the tag', t.outcome(:cnd, 'Mon1'), 'not_sent/no_longer_matched');
select t.eq('send day, send to unsubscribed: Unsub', t.outcome(:legal, 'Unsub'), 'sending');
select t.eq('send day, send to unsubscribed: Bounce', t.outcome(:legal, 'Bounce'), 'not_sent/bounced');
select t.eq('send day, through a referral: Ref', t.outcome(:ref, 'Ref'), 'sending');
select t.eq('send day, through a referral: nobody else',
  (select count(*) from public.email_sends where automatic_email_id = :ref), 1::bigint);
select t.eq('send day, without a referral: not Ref', t.outcome(:noref, 'Ref'), 'no row');
select t.eq('send day, without a referral: Mon1', t.outcome(:noref, 'Mon1'), 'sending');
select t.eq('send day, review: the approved one', t.outcome(:rev, 'Mon1'), 'sending');
select t.eq('send day, review: the rest wait (only Unsub and Bounce are recorded, as not sent)',
  (select string_agg(p.first_name || '=' || s.status, ',' order by p.first_name collate "C")
   from public.email_sends s join public.people p on p.id = s.person_id where s.automatic_email_id = :rev),
  'Bounce=not_sent,Mon1=sending,Unsub=not_sent');
select t.eq('send day: a deleted person gets nothing', (select count(*) from public.email_sends where person_id = t.p('Lategone')), 0::bigint);
select t.eq('never two occurrences of one join email for one person',
  (select max(c) from (select count(*) c from public.email_occurrences o join public.automatic_emails e on e.id = o.automatic_email_id
   where e.trigger like 'join%' group by o.automatic_email_id, o.person_id) x), 1::bigint);
select t.eq('never two sends of one email for one person',
  (select max(c) from (select count(*) c from public.email_sends group by automatic_email_id, person_id) x), 1::bigint);

-- ---------- other triggers are untouched ----------
insert into ids values ('tagged', t.publish(t.draft('Tagged', 'tag_added', 1, 'months',
  jsonb_build_object('trigger_tag_id', (select id from ids where name = 'X')))));
select t.eq('a tag email queues nothing for people who already have the tag', t.total((select id from ids where name = 'tagged')), 0::bigint);
insert into ids values ('cancel', t.publish(t.draft('Goodbye', 'cancelled', 1, 'months')));
select t.eq('a cancel email queues nothing on publish', t.total((select id from ids where name = 'cancel')), 0::bigint);

-- ---------- two publishes at once ----------
insert into ids values ('twice', t.draft('Six months', 'join_any', 6, 'months'));
select t.connect('a');
select t.connect('b');
select dblink_exec('a', 'begin');
select * from dblink('a', format('select public.publish_automatic_email(%L)', (select id from ids where name = 'twice'))) as x(r text[]);
select dblink_send_query('b', format('select public.publish_automatic_email(%L)', (select id from ids where name = 'twice')));
select t.eq('the second publish waits for the first', t.waiting('b'), true);
select dblink_exec('a', 'commit');
select * from dblink_get_result('b', false) as x(r text[]);
select t.eq('then is refused', dblink_error_message('b') like '%Only drafts can be published%', true);
select * from dblink_get_result('b', false) as x(r text[]);
select t.eq('one occurrence each',
  (select max(c) from (select count(*) c from public.email_occurrences where automatic_email_id = (select id from ids where name = 'twice') group by person_id) x), 1::bigint);
select t.eq('for everyone whose six months are still to come', t.queued((select id from ids where name = 'twice')),
  'Addnew,Bounce,Mon1,Ref,Today,Trig,Unsub,While,Xtag,Yday,Ytag');

-- ---------- someone joins at the moment of publishing ----------
insert into ids values ('race1', t.draft('Race one', 'join_any', 6, 'months')), ('race2', t.draft('Race two', 'join_any', 6, 'months'));
insert into public.people (email, first_name) values ('racea@example.org', 'Racea'), ('raceb@example.org', 'Raceb');

-- The join is uncommitted when publishing starts: publishing waits for it, then sees it.
select dblink_exec('a', 'begin');
select dblink_exec('a', format('insert into public.memberships (person_id) values (%L)', t.p('Racea')));
select dblink_send_query('b', format('select public.publish_automatic_email(%L)', (select id from ids where name = 'race1')));
select t.eq('publishing waits for the join', t.waiting('b'), true);
select dblink_exec('a', 'commit');
select * from dblink_get_result('b') as x(r text[]);
select * from dblink_get_result('b') as x(r text[]);
select t.eq('the joiner is queued once', t.n((select id from ids where name = 'race1'), 'Racea'), 1::bigint);

-- Publishing is uncommitted when the join comes: the join waits for it, then the join trigger queues it.
select dblink_exec('a', 'begin');
select * from dblink('a', format('select public.publish_automatic_email(%L)', (select id from ids where name = 'race2'))) as x(r text[]);
select dblink_send_query('b', format('insert into public.memberships (person_id) values (%L)', t.p('Raceb')));
select t.eq('the join waits for publishing', t.waiting('b'), true);
select dblink_exec('a', 'commit');
select * from dblink_get_result('b') as x(r text);
select * from dblink_get_result('b') as x(r text);
select t.eq('the joiner is queued once', t.n((select id from ids where name = 'race2'), 'Raceb'), 1::bigint);
select t.eq('and for the other email too', t.n((select id from ids where name = 'race1'), 'Raceb'), 1::bigint);
select dblink_disconnect('a');
select dblink_disconnect('b');

select 'ALL QUEUE FOR CURRENT MEMBERS TESTS PASSED';
