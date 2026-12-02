\set ON_ERROR_STOP 1
-- Sends left 'sending' by a failed try (or not reached by the run) are checked again before the next run hands
-- them out: supabase/migrations/20261202000900_recheck_retried_sends.sql. Every check raises on failure.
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
-- How many times the next run would hand this person's send out.
create function t.handed_out(p_name text, p_email uuid) returns integer language plpgsql as $$
begin
  perform public.prepare_due_sends();
  return (select count(*) from public.email_deliveries() d
          join public.email_sends s on s.id = d.send_id
          where s.person_id = t.p(p_name) and s.automatic_email_id = p_email);
end $$;
create function t.outcome(p_name text, p_email uuid) returns text language sql as $$
  select coalesce((select status || coalesce('/' || not_sent_reason, '') from public.email_sends
                   where person_id = t.p(p_name) and automatic_email_id = p_email), 'no row') $$;

-- ---------- fixture ----------
insert into public.people (email, first_name) values
  ('link@example.org', 'Link'), ('admin@example.org', 'Admin'), ('bounce@example.org', 'Bounce'),
  ('untag@example.org', 'Untag'), ('cancel@example.org', 'Cancel'), ('delete@example.org', 'Delete'),
  ('late@example.org', 'Late'), ('same@example.org', 'Same'),
  ('legal@example.org', 'Legal'), ('legalbounce@example.org', 'Legalbounce'),
  ('repub@example.org', 'Repub'), ('repubsame@example.org', 'Repubsame');
insert into public.memberships (person_id, join_emails) select id, false from public.people;

create temp table ids (name text primary key, id uuid);
insert into ids values ('tag', public.create_tag('Volunteer')), ('legal_tag', public.create_tag('Board')),
  ('repub_tag', public.create_tag('Donor')), ('other', public.create_tag('Newsletter'));
insert into ids values ('email', t.email('Thanks for volunteering', (select id from ids where name = 'tag')));
insert into ids values ('legal', t.email('Board notice', (select id from ids where name = 'legal_tag'),
  '{"send_to_unsubscribed": true}'));
insert into ids values ('repub', t.email('Donor thanks', (select id from ids where name = 'repub_tag')));
\set e '(select id from ids where name = ''email'')'
\set l '(select id from ids where name = ''legal'')'
\set r '(select id from ids where name = ''repub'')'

select public.tag_members((select id from ids where name = 'tag'),
  array(select t.p(n) from unnest(array['Link','Admin','Bounce','Untag','Cancel','Delete','Late','Same']) n));
select public.tag_members((select id from ids where name = 'legal_tag'), array[t.p('Legal'), t.p('Legalbounce')]);
select public.tag_members((select id from ids where name = 'other'), array[t.p('Repub')]);
select public.tag_members((select id from ids where name = 'repub_tag'), array[t.p('Repub'), t.p('Repubsame')]);

-- Today's run: everyone is ready, and every try fails except Late's, which the run doesn't reach.
select t.eq('ready', public.prepare_due_sends(), 12);
select public.record_send_result(s.id, null, 'SMTP timeout')
from public.email_sends s where s.person_id <> t.p('Late');
select t.eq('a failed try waits for the next run', t.outcome('Same', :e), 'sending');

-- ---------- what happens before the next run ----------
select public.unsubscribe_by_token((select unsubscribe_token from public.people where first_name = 'Link'));
select t.eq('unsubscribed by link: not handed out even before preparing',
  (select count(*) from public.email_deliveries() where send_id = t.send('Link', :e)), 0::bigint);
select public.unsubscribe_member(t.p('Admin'));
update public.people set bounced_at = now() where first_name in ('Bounce', 'Legalbounce');
select public.untag_members((select id from ids where name = 'tag'), array[t.p('Untag')]);
select public.cancel_memberships(array[t.p('Cancel')]);
select public.delete_people(array[t.p('Delete')]);
select public.unsubscribe_member(t.p('Late'));
select public.unsubscribe_member(t.p('Legal'));

-- Unpublished, edited so Repub no longer matches, published again.
select public.unpublish_automatic_email(:r);
select public.save_automatic_email(:r, jsonb_build_object('conditions', jsonb_build_object(
  'version', 2, 'rows', jsonb_build_array('never'), 'only', '[]'::jsonb,
  'never', jsonb_build_array((select id from ids where name = 'other')), 'joined', '{"op":"any"}'::jsonb)));
select t.eq('an unpublished email hands nothing out', t.handed_out('Repubsame', :r), 0);
select t.eq('and its sends wait unchecked', t.outcome('Repub', :r), 'sending');
select t.eq('republished', public.publish_automatic_email(:r), '{}'::text[]);

-- ---------- the next run ----------
select t.eq('unsubscribed by link', t.handed_out('Link', :e), 0);
select t.eq('unsubscribed by link: recorded', t.outcome('Link', :e), 'not_sent/unsubscribed');
select t.eq('unsubscribed by an admin', t.handed_out('Admin', :e), 0);
select t.eq('unsubscribed by an admin: recorded', t.outcome('Admin', :e), 'not_sent/unsubscribed');
select t.eq('bounced', t.handed_out('Bounce', :e), 0);
select t.eq('bounced: recorded', t.outcome('Bounce', :e), 'not_sent/bounced');
select t.eq('tag removed', t.handed_out('Untag', :e), 0);
select t.eq('tag removed: recorded', t.outcome('Untag', :e), 'not_sent/no_longer_matched');
select t.eq('membership cancelled', t.handed_out('Cancel', :e), 0);
select t.eq('membership cancelled: recorded', t.outcome('Cancel', :e), 'not_sent/not_a_member');
select t.eq('person deleted', (select count(*) from public.email_deliveries() d
  join public.email_sends s on s.id = d.send_id join public.people p on p.id = s.person_id
  where p.deleted_at is not null), 0::bigint);
select t.eq('not reached last run, then unsubscribed', t.handed_out('Late', :e), 0);
select t.eq('not reached: recorded', t.outcome('Late', :e), 'not_sent/unsubscribed');
select t.eq('unpublished, edited and republished', t.handed_out('Repub', :r), 0);
select t.eq('republished: recorded', t.outcome('Repub', :r), 'not_sent/no_longer_matched');
select t.eq('"also send to unsubscribed" still goes', t.handed_out('Legal', :l), 1);
select t.eq('"also send to unsubscribed" skips a bounce', t.handed_out('Legalbounce', :l), 0);
select t.eq('"also send to unsubscribed" bounce: recorded', t.outcome('Legalbounce', :l), 'not_sent/bounced');
select t.eq('a closed send keeps its try', (select attempts from public.email_sends where id = t.send('Link', :e)), 1);

-- ---------- nothing changed: the retry still goes, once ----------
select t.eq('nothing changed', t.handed_out('Same', :e), 1);
select t.eq('republished with nothing changed for them', t.handed_out('Repubsame', :r), 1);
select public.record_send_result(t.send('Same', :e), 'msg-1', null);
select t.eq('sent', t.outcome('Same', :e), 'sent');
select t.eq('and not again', t.handed_out('Same', :e), 0);
select public.record_send_result(t.send('Repubsame', :r), null, 'SMTP timeout');
select t.eq('two failed tries', (select attempts from public.email_sends where id = t.send('Repubsame', :r)), 2);
select t.eq('third try still goes', t.handed_out('Repubsame', :r), 1);

do $$ begin raise notice 'ALL RETRIED SENDS TESTS PASSED'; end $$;
