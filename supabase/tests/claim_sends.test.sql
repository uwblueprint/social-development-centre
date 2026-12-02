\set ON_ERROR_STOP 1
-- claim_sends(): each send handed to one run at a time, 15 minutes per claim, and exactly what email_deliveries()
-- hands out: supabase/migrations/20261202001800_claim_sends.sql. Every check raises on failure.
create extension dblink;
create schema t;
create function t.eq(label text, got anyelement, want anyelement) returns void language plpgsql as $$
begin
  if got is distinct from want then raise exception 'FAIL %: got %, want %', label, got, want; end if;
  raise notice 'ok  %', label;
end $$;

create or replace function public.is_admin() returns boolean language sql stable as $$ select true $$;

create function t.p(p_name text) returns uuid language sql as $$
  select id from public.people where first_name = p_name $$;
create function t.email(p_name text, p_tag uuid, p_extra jsonb default '{}') returns uuid language plpgsql as $$
declare id uuid := public.create_automatic_email();
begin
  perform public.save_automatic_email(id, jsonb_build_object(
    'name', p_name, 'trigger', 'tag_added', 'trigger_tag_id', p_tag, 'subject', 'Hello',
    'body', '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Hi"}]}]}'::jsonb) || p_extra);
  if cardinality(public.publish_automatic_email(id)) > 0 then raise exception 'publish blocked'; end if;
  return id;
end $$;
create function t.send(p_name text, p_email uuid) returns uuid language sql as $$
  select id from public.email_sends where person_id = t.p(p_name) and automatic_email_id = p_email $$;
create function t.outcome(p_name text, p_email uuid) returns text language sql as $$
  select coalesce((select status || coalesce('/' || not_sent_reason, '') from public.email_sends
                   where person_id = t.p(p_name) and automatic_email_id = p_email), 'no row') $$;
create function t.names(p_ids uuid[]) returns text language sql as $$
  select coalesce(string_agg(p.first_name, ',' order by p.first_name), '')
  from public.email_sends s join public.people p on p.id = s.person_id where s.id = any(p_ids) $$;
create function t.claim(p_limit integer) returns text language sql as $$
  select t.names(array(select send_id from public.claim_sends(p_limit))) $$;
create function t.all_deliveries() returns text language sql as $$
  select coalesce(string_agg(d::text, ' | ' order by d.send_id), '') from public.email_deliveries() d $$;
create function t.all_claimed() returns text language sql as $$
  select coalesce(string_agg(d::text, ' | ' order by d.send_id), '') from public.claim_sends(null) d $$;
-- As if every claim had run out: what a run 15 minutes later would see.
create function t.expire() returns void language sql as $$
  update public.email_sends set claimed_at = claimed_at - interval '16 minutes' where claimed_at is not null $$;

-- ---------- access ----------
select t.eq('anon cannot claim', has_function_privilege('anon', 'public.claim_sends(integer)', 'execute'), false);
select t.eq('authenticated cannot claim',
  has_function_privilege('authenticated', 'public.claim_sends(integer)', 'execute'), false);
select t.eq('service_role can claim',
  has_function_privilege('service_role', 'public.claim_sends(integer)', 'execute'), true);
select t.eq('no grant to public', (select count(*) from pg_proc p, aclexplode(p.proacl) a
  where p.oid = 'public.claim_sends(integer)'::regprocedure and a.grantee = 0), 0::bigint);
select t.eq('email_deliveries still closed to authenticated',
  has_function_privilege('authenticated', 'public.email_deliveries()', 'execute'), false);
select t.eq('record_send_result still closed to authenticated',
  has_function_privilege('authenticated', 'public.record_send_result(uuid, text, text)', 'execute'), false);

-- ---------- fixture ----------
insert into public.people (email, first_name) values
  ('ada@example.org', 'Ada'), ('ben@example.org', 'Ben'), ('cy@example.org', 'Cy'), ('dee@example.org', 'Dee'),
  ('eve@example.org', 'Eve'), ('fay@example.org', 'Fay'), ('gus@example.org', 'Gus'), ('hal@example.org', 'Hal'),
  ('legal@example.org', 'Legal'), ('bounce@example.org', 'Bounce'), ('quit@example.org', 'Quit'),
  ('held@example.org', 'Held');
insert into public.memberships (person_id, join_emails) select id, false from public.people;

create temp table ids (name text primary key, id uuid);
insert into ids values ('tag', public.create_tag('Volunteer')), ('legal_tag', public.create_tag('Board')),
  ('off_tag', public.create_tag('Donor'));
insert into ids values ('email', t.email('Thanks for volunteering', (select id from ids where name = 'tag')));
insert into ids values ('legal', t.email('Board notice', (select id from ids where name = 'legal_tag'),
  '{"send_to_unsubscribed": true}'));
insert into ids values ('off', t.email('Donor thanks', (select id from ids where name = 'off_tag')));
\set e '(select id from ids where name = ''email'')'
\set l '(select id from ids where name = ''legal'')'
\set o '(select id from ids where name = ''off'')'

select public.tag_members((select id from ids where name = 'tag'),
  array(select t.p(n) from unnest(array['Ada','Ben','Cy','Dee','Eve','Fay','Gus','Hal','Bounce','Quit']) n));
select public.tag_members((select id from ids where name = 'legal_tag'), array[t.p('Legal')]);
select public.tag_members((select id from ids where name = 'off_tag'), array[t.p('Held')]);

-- An Outbox edit for Ada, an unsubscribed person on a "send to unsubscribed" email, a bounce, an unsubscribe
-- after the send was made, and an unpublished email.
select public.edit_send((select id from public.email_occurrences where person_id = t.p('Ada') and automatic_email_id = :e),
  t.p('Ada'), 'Just for Ada', '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Edited"}]}]}');
select public.unsubscribe_member(t.p('Legal'));
update public.people set bounced_at = now() where first_name = 'Bounce';

select t.eq('ready', public.prepare_due_sends(), 11);
-- Sends made in one statement share created_at; spread them out so the order is the people's names.
update public.email_sends s set created_at = timestamptz '2026-12-01' + n.i * interval '1 second'
from (select s2.id, row_number() over (order by p.first_name) as i
      from public.email_sends s2 join public.people p on p.id = s2.person_id) n
where n.id = s.id;
select public.unsubscribe_member(t.p('Quit'));
select public.unpublish_automatic_email(:o);

-- ---------- the same sends as email_deliveries() ----------
select t.eq('email_deliveries hands out', (select count(*) from public.email_deliveries()), 9::bigint);
create temp table before as select t.all_deliveries() as rows;
select t.eq('claiming everything hands out exactly the same rows', t.all_claimed(), (select rows from before));
select t.eq('the edit is in it', (select subject from public.email_deliveries() where send_id = t.send('Ada', :e)),
  'Just for Ada');
select t.eq('"send to unsubscribed" is in it', t.names(array(select send_id from public.email_deliveries())) like '%Legal%', true);
select t.eq('not the one who unsubscribed after the send was made', t.outcome('Quit', :e), 'sending');
select t.eq('every handed-out send is claimed', (select count(*) from public.email_sends where claimed_at is not null), 9::bigint);
select t.eq('a second claim gets nothing', t.claim(null), '');
select t.eq('email_deliveries itself ignores claims (the code before this)',
  (select count(*) from public.email_deliveries()), 9::bigint);

-- ---------- 15 minutes ----------
update public.email_sends set claimed_at = now() - interval '14 minutes' where id = t.send('Ben', :e);
update public.email_sends set claimed_at = now() - interval '16 minutes' where id = t.send('Cy', :e);
select t.eq('a claim 16 minutes old is handed out again; 14 minutes is not', t.claim(null), 'Cy');
select t.eq('and claimed afresh', (select claimed_at > now() - interval '1 minute' from public.email_sends where id = t.send('Cy', :e)), true);

-- ---------- batches, in due order ----------
select t.expire();
select t.eq('first batch', t.claim(3), 'Ada,Ben,Cy');
select t.eq('second batch', t.claim(3), 'Dee,Eve,Fay');
select t.eq('third batch', t.claim(3), 'Gus,Hal,Legal');
select t.eq('then nothing', t.claim(3), '');

-- ---------- two runs at the same moment ----------
select t.expire();
select dblink_connect('other', format('host=127.0.0.1 port=%s dbname=%s user=postgres', current_setting('port'), current_database()));
select dblink_exec('other', 'begin');
create temp table other_claim as
  select * from dblink('other', 'select send_id from public.claim_sends(4)') as x(send_id uuid);
select t.eq('the other run claims four, not yet committed', t.names(array(select send_id from other_claim)), 'Ada,Ben,Cy,Dee');
select t.eq('this run skips the rows the other one holds', t.claim(null), 'Eve,Fay,Gus,Hal,Legal');
select dblink_exec('other', 'commit');
select t.eq('and still gets none of them once it commits', t.claim(null), '');
select t.eq('the other run''s claims stand', (select count(*) from public.email_sends
  where id in (select send_id from other_claim) and claimed_at > now() - interval '1 minute'), 4::bigint);
select dblink_exec('other', 'begin');
create temp table other_rollback as
  select * from dblink('other', 'select send_id from public.claim_sends(null)') as x(send_id uuid);
select t.eq('nothing left for a third run', (select count(*) from other_rollback), 0::bigint);
select dblink_exec('other', 'rollback');
select dblink_disconnect('other');

-- ---------- a run that died, then the person unsubscribed ----------
select t.expire();
select t.eq('claimed by a run that died', t.claim(1), 'Ada');
select public.unsubscribe_member(t.p('Ada'));
select t.expire();
select t.eq('not handed out again', t.names(array(select send_id from public.claim_sends(null))) like '%Ada%', false);
select public.prepare_due_sends();
select t.eq('and closed by the next prepare', t.outcome('Ada', :e), 'not_sent/unsubscribed');

-- ---------- unsubscribed between two batches of the same run ----------
select t.expire();
select t.eq('batch one', t.claim(1), 'Ben');
select public.unsubscribe_member(t.p('Cy'));
select t.eq('batch two skips who unsubscribed meanwhile', t.claim(1), 'Dee');

-- ---------- recording ----------
select t.expire();
select public.claim_sends(null);
select public.record_send_result(t.send('Ben', :e), 'msg-ben', null);
select public.record_send_result(t.send('Dee', :e), null, 'SMTP timeout');
select t.eq('sent', t.outcome('Ben', :e), 'sent');
select t.eq('a failed try waits', t.outcome('Dee', :e), 'sending');
select t.eq('and is not handed out again in the same run', t.claim(null), '');
select t.expire();
select t.eq('a sent one is never handed out again', t.names(array(select send_id from public.claim_sends(null))) like '%Ben%', false);
select t.expire();
select public.record_send_result(t.send('Dee', :e), null, 'SMTP timeout');
select t.eq('second failure keeps it', t.outcome('Dee', :e), 'sending');
select t.eq('third try still goes', t.names(array(select send_id from public.claim_sends(null))) like '%Dee%', true);
select public.record_send_result(t.send('Dee', :e), null, 'SMTP timeout');
select t.eq('three failures: not sent', t.outcome('Dee', :e), 'not_sent/failed');
select t.expire();
select t.eq('and never handed out again', t.names(array(select send_id from public.claim_sends(null))) like '%Dee%', false);
select t.eq('three tries counted', (select attempts from public.email_sends where id = t.send('Dee', :e)), 3);
select t.eq('claiming counts no tries', (select attempts from public.email_sends where id = t.send('Eve', :e)), 0);

-- ---------- an unpublished email, published again ----------
select t.expire();
select t.eq('an unpublished email''s sends are not handed out', t.names(array(select send_id from public.claim_sends(null))) like '%Held%', false);
select t.eq('republished', public.publish_automatic_email(:o), '{}'::text[]);
select t.expire();
select t.eq('then they are', t.names(array(select send_id from public.claim_sends(null))) like '%Held%', true);

do $$ begin raise notice 'ALL CLAIM SENDS TESTS PASSED'; end $$;
