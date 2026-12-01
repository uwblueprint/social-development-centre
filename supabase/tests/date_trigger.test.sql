\set ON_ERROR_STOP 1
-- The date trigger: supabase/migrations/20261128000300_automatic_email_date_trigger.sql.
-- Every check raises on failure.
create schema t; create or replace function t.eq(label text, got anyelement, want anyelement) returns void language plpgsql as $$
begin
  if got is distinct from want then raise exception 'FAIL %: got %, want %', label, got, want; end if;
  raise notice 'ok  %', label;
end $$;

-- Admin sign-in isn't under test here.
create or replace function public.is_admin() returns boolean language sql stable as $$ select true $$;

-- ---------- fixture ----------
insert into public.people (id, email, first_name, unsubscribe_token) values
  ('00000000-0000-0000-0000-00000000000a', 'amara@example.org', 'Amara', gen_random_uuid()),
  ('00000000-0000-0000-0000-00000000000b', 'bea@example.org', 'Bea', gen_random_uuid()),
  ('00000000-0000-0000-0000-00000000000c', 'carl@example.org', 'Carl', gen_random_uuid());
insert into public.memberships (person_id, joined_at, join_emails) values
  ('00000000-0000-0000-0000-00000000000a', now() - interval '1 year', false),
  ('00000000-0000-0000-0000-00000000000b', now() - interval '1 year', false);

create temp table ids as select public.create_automatic_email() as id;
\set email '(select id from ids)'
select public.save_automatic_email(:email, jsonb_build_object(
  'name', 'Holiday hours', 'trigger', 'on_date', 'subject', 'Our holiday hours',
  'body', '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Hi"}]}]}'::jsonb));

-- ---------- publishing needs a date that hasn't passed ----------
select t.eq('no date blocks', 'pick a date' = any (public.publish_automatic_email(:email)), true);
select public.save_automatic_email(:email, jsonb_build_object('send_on', public.toronto_today() - 1));
select t.eq('past date blocks', 'pick a date that hasn''t passed' = any (public.publish_automatic_email(:email)), true);
select t.eq('still a draft', (select state from public.automatic_emails where id = :email), 'draft');

select public.save_automatic_email(:email, jsonb_build_object('send_on', public.toronto_today() + 5));
select t.eq('publishes', public.publish_automatic_email(:email), '{}'::text[]);

-- ---------- queued for every member, due on the date ----------
select t.eq('one per member', (select count(*) from public.email_occurrences where automatic_email_id = :email), 2::bigint);
select t.eq('due on the date', (select bool_and(due_on = public.toronto_today() + 5) from public.email_occurrences where automatic_email_id = :email), true);
select t.eq('not a member: none', (select count(*) from public.email_occurrences where automatic_email_id = :email
  and person_id = '00000000-0000-0000-0000-00000000000c'), 0::bigint);

-- Someone who joins before the date gets it too, even with join emails off.
insert into public.memberships (person_id, joined_at, join_emails) values ('00000000-0000-0000-0000-00000000000c', now(), false);
select t.eq('new member queued', (select count(*) from public.email_occurrences where automatic_email_id = :email), 3::bigint);

-- ---------- unpublish, move the date, publish again ----------
select public.unpublish_automatic_email(:email);
select t.eq('paused', (select bool_and(status = 'paused') from public.email_occurrences where automatic_email_id = :email), true);
select public.save_automatic_email(:email, jsonb_build_object('send_on', public.toronto_today() + 7));
select t.eq('republishes', public.publish_automatic_email(:email), '{}'::text[]);
select t.eq('no duplicates', (select count(*) from public.email_occurrences where automatic_email_id = :email), 3::bigint);
select t.eq('takes the new date', (select bool_and(status = 'pending' and due_on = public.toronto_today() + 7 and not missed)
  from public.email_occurrences where automatic_email_id = :email), true);

-- ---------- the copy keeps the date ----------
create temp table copy as select public.duplicate_automatic_email(:email) as id;
select t.eq('duplicate keeps date', (select send_on from public.automatic_emails where id = (select id from copy)),
  public.toronto_today() + 7);

-- ---------- nothing goes early; on the day, everyone ----------
select t.eq('nothing before the date', public.prepare_due_sends(public.toronto_today() + 6), 0);
select t.eq('all three on the date', public.prepare_due_sends(public.toronto_today() + 7), 3);
select t.eq('member history label', (select distinct started_by from public.member_email_history where automatic_email_id = :email), 'set_date');

-- ---------- switching away from the date drops its queue ----------
create temp table ids2 as select public.duplicate_automatic_email(:email) as id;
select public.save_automatic_email((select id from ids2), jsonb_build_object('send_on', public.toronto_today() + 3));
select public.publish_automatic_email((select id from ids2));
select public.unpublish_automatic_email((select id from ids2));
select public.save_automatic_email((select id from ids2), jsonb_build_object('trigger', 'join_any'));
select public.publish_automatic_email((select id from ids2));
select t.eq('date queue cancelled', (select bool_and(status = 'cancelled') from public.email_occurrences where automatic_email_id = (select id from ids2)), true);

select 'ALL DATE TRIGGER TESTS PASSED';
