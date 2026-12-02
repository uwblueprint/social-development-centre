\set ON_ERROR_STOP 1
-- The cancellation trigger: supabase/migrations/20261201000100_cancellation_trigger.sql.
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

-- A join email, 30 days after joining, and the cancellation email, within 24 hours.
create temp table ids (name text primary key, id uuid);
insert into ids select 'join', public.create_automatic_email();
insert into ids select 'cancel', public.create_automatic_email();
insert into ids select 'draft', public.create_automatic_email();
select public.save_automatic_email((select id from ids where name = 'join'), jsonb_build_object(
  'name', 'One month in', 'trigger', 'join_any', 'delay_amount', 30, 'delay_unit', 'days', 'subject', 'A month in',
  'body', '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Hi"}]}]}'::jsonb));
select public.save_automatic_email((select id from ids where name = 'cancel'), jsonb_build_object(
  'name', 'Cancellation confirmed', 'trigger', 'cancelled', 'delay_amount', 0, 'delay_unit', 'days',
  'subject', 'Your membership is cancelled',
  'body', '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Sorry to see you go"}]}]}'::jsonb));
select public.save_automatic_email((select id from ids where name = 'draft'), jsonb_build_object(
  'name', 'Unpublished', 'trigger', 'cancelled', 'subject', 'Draft',
  'body', '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Hi"}]}]}'::jsonb));
select t.eq('join email publishes', public.publish_automatic_email((select id from ids where name = 'join')), '{}'::text[]);
select t.eq('cancellation email publishes', public.publish_automatic_email((select id from ids where name = 'cancel')), '{}'::text[]);

-- ---------- the survey link isn't available ----------
select t.eq('no survey link for cancellations', public.email_field_available('cancelled', 'community_survey_link'), false);
select t.eq('join date still is', public.email_field_available('cancelled', 'join_date'), true);
select t.eq('survey link still is for joins', public.email_field_available('join_any', 'community_survey_link'), true);

-- ---------- joining queues nothing for the cancellation email ----------
insert into public.memberships (person_id, joined_at, join_emails) values
  ('00000000-0000-0000-0000-00000000000a', timestamptz '2026-03-04 12:00-05', true),
  ('00000000-0000-0000-0000-00000000000b', now(), true);
-- Amara joined long ago, so her join email is past; give her a fresh one so there's something to stop.
insert into public.email_occurrences (automatic_email_id, key, trigger, person_id, event_at, due_on)
values ((select id from ids where name = 'join'), 'join:amara:test', 'join_any', '00000000-0000-0000-0000-00000000000a',
        now(), public.toronto_today() + 30);
select t.eq('no cancellation queued on join', (select count(*) from public.email_occurrences
  where automatic_email_id = (select id from ids where name = 'cancel')), 0::bigint);

-- ---------- each cancel queues one, whoever makes it ----------
select t.eq('member cancels', public.end_membership('00000000-0000-0000-0000-00000000000a', 'member', 'Moving away'), true);
select t.eq('admin cancels', public.cancel_memberships(array['00000000-0000-0000-0000-00000000000b'::uuid]), 1);
select t.eq('one each, due today', (select count(*) from public.email_occurrences
  where automatic_email_id = (select id from ids where name = 'cancel') and due_on = public.toronto_today()
    and key like 'cancelled:%' and context ? 'cancellation_id'), 2::bigint);
select t.eq('drafts queue nothing', (select count(*) from public.email_occurrences
  where automatic_email_id = (select id from ids where name = 'draft')), 0::bigint);
select t.eq('not a member: no cancel, no email', public.end_membership('00000000-0000-0000-0000-00000000000c', 'member'), false);

-- ---------- the Outbox: the cancellation email, nothing else ----------
select t.eq('Outbox shows the cancellation email', (select count(*) from public.outbox_upcoming(60) u
  where u.automatic_email_id = (select id from ids where name = 'cancel')), 2::bigint);
select t.eq('Outbox drops their other emails', (select count(*) from public.outbox_upcoming(60) u
  where u.automatic_email_id = (select id from ids where name = 'join')), 0::bigint);

-- ---------- someone who rejoins before it sends doesn't get it ----------
insert into public.memberships (person_id, joined_at, join_emails) values ('00000000-0000-0000-0000-00000000000b', now(), false);
select t.eq('rejoined: out of the Outbox', (select count(*) from public.outbox_upcoming(60) u
  where u.automatic_email_id = (select id from ids where name = 'cancel')), 1::bigint);

-- ---------- send day ----------
select t.eq('one ready today', public.prepare_due_sends(public.toronto_today()), 1);
select t.eq('Amara gets it', (select status from public.email_sends
  where automatic_email_id = (select id from ids where name = 'cancel') and person_id = '00000000-0000-0000-0000-00000000000a'), 'sending');
select t.eq('Bea rejoined: not sent', (select not_sent_reason from public.email_sends
  where automatic_email_id = (select id from ids where name = 'cancel') and person_id = '00000000-0000-0000-0000-00000000000b'),
  'no_longer_matched');
select t.eq('join date of the cancelled membership', (select fields ->> 'join_date' from public.email_deliveries()
  where to_email = 'amara@example.org'), 'March 4, 2026');
select t.eq('no refer link for a non-member', (select can_refer from public.email_deliveries() where to_email = 'amara@example.org'), false);
select t.eq('member history label', (select started_by from public.member_email_history
  where automatic_email_id = (select id from ids where name = 'cancel') and person_id = '00000000-0000-0000-0000-00000000000a'),
  'cancelled');

-- ---------- nothing else goes to them ----------
select public.prepare_due_sends(public.toronto_today() + 30);
select t.eq('later email not sent', (select not_sent_reason from public.email_sends
  where automatic_email_id = (select id from ids where name = 'join') and person_id = '00000000-0000-0000-0000-00000000000a'),
  'not_a_member');

-- ---------- conditions use their tags and the membership they cancelled ----------
select public.unpublish_automatic_email((select id from ids where name = 'cancel'));
select public.save_automatic_email((select id from ids where name = 'cancel'), jsonb_build_object(
  'conditions', jsonb_build_object('version', 2, 'only', '[]'::jsonb, 'never', '[]'::jsonb,
    'joined', jsonb_build_object('op', 'before', 'from', '2026-06-01'))));
select t.eq('joined before June: matches', public.automatic_email_matches((select id from ids where name = 'cancel'),
  '00000000-0000-0000-0000-00000000000a'), true);
select public.save_automatic_email((select id from ids where name = 'cancel'), jsonb_build_object(
  'conditions', jsonb_build_object('version', 2, 'only', '[]'::jsonb, 'never', '[]'::jsonb,
    'joined', jsonb_build_object('op', 'after', 'from', '2026-06-01'))));
select t.eq('joined after June: doesn''t', public.automatic_email_matches((select id from ids where name = 'cancel'),
  '00000000-0000-0000-0000-00000000000a'), false);
select t.eq('a member never matches a cancellation email', public.automatic_email_matches((select id from ids where name = 'cancel'),
  '00000000-0000-0000-0000-00000000000b'), false);

select 'ALL CANCELLATION TRIGGER TESTS PASSED';
