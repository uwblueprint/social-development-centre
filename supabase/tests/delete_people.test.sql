-- Tests for 20261202000000_delete_people.sql. Each check raises if it fails.

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@example.org'),
  ('00000000-0000-0000-0000-0000000000d1', 'dana@example.org'),
  ('00000000-0000-0000-0000-0000000000e1', 'nat@example.org');
insert into public.people (id, email, first_name, last_name, user_id) values
  ('10000000-0000-0000-0000-0000000000a1', 'admin@example.org', 'Ada', 'Admin', '00000000-0000-0000-0000-0000000000a1'),
  ('10000000-0000-0000-0000-0000000000a2', 'bea@example.org', 'Bea', 'Boss', null),
  ('10000000-0000-0000-0000-0000000000d1', 'dana@example.org', 'Dana', 'Deleted', '00000000-0000-0000-0000-0000000000d1'),
  ('10000000-0000-0000-0000-0000000000d2', 'cal@example.org', 'Cal', 'Cancelled', null),
  ('10000000-0000-0000-0000-0000000000b1', 'bob@example.org', 'Bob', 'Referrer', null),
  ('10000000-0000-0000-0000-0000000000f1', 'fay@example.org', 'Fay', 'Friend', null),
  ('10000000-0000-0000-0000-0000000000e1', 'nat@example.org', 'Nat', 'Member', '00000000-0000-0000-0000-0000000000e1'),
  ('10000000-0000-0000-0000-0000000000c1', 'old@example.org', 'Olu', 'Old', null);
insert into public.admins (person_id) values
  ('10000000-0000-0000-0000-0000000000a1'), ('10000000-0000-0000-0000-0000000000a2');

create schema t;
grant usage on schema t to public;
create function t.ok(p_name text, p_ok boolean) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAIL %', p_name; end if;
  raise notice 'ok  %', p_name;
end;
$$;
create function t.sign_in(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_user::text, false);
  perform set_config('request.jwt.claims',
    jsonb_build_object('amr', jsonb_build_array(jsonb_build_object('method', 'otp', 'timestamp', extract(epoch from now())::bigint)))::text, false);
  set role authenticated;
end;
$$;
create function t.as_admin() returns void language sql as $$ select t.sign_in('00000000-0000-0000-0000-0000000000a1') $$;
create function t.raises(p_sql text, p_state text) returns boolean language plpgsql as $$
begin
  execute p_sql;
  return false;
exception when others then
  return sqlstate = p_state;
end;
$$;
create function t.refused(p_sql text) returns boolean language sql as $$ select t.raises(p_sql, '42501') $$;
-- How many rows in the tables delete_people clears still point at this person.
create function t.left_behind(p uuid) returns integer language sql as $$
  select (
    (select count(*) from public.member_notes where person_id = p) +
    (select count(*) from public.member_tags where person_id = p) +
    (select count(*) from public.tag_events where person_id = p) +
    (select count(*) from public.member_events where person_id = p) +
    (select count(*) from public.subscription_events where person_id = p) +
    (select count(*) from public.email_sends where person_id = p) +
    (select count(*) from public.email_occurrences where person_id = p) +
    (select count(*) from public.memberships where person_id = p) +
    (select count(*) from public.membership_cancellations where person_id = p) +
    (select count(*) from public.survey_invites where person_id = p) +
    (select count(*) from public.survey_responses where person_id = p) +
    (select count(*) from public.referrals where referrer_id = p or referred_id = p)
  )::integer
$$;
grant execute on all functions in schema t to public;

-- ---------- Dana: something in every table a person can be in ----------
insert into public.referrals (id, referrer_id, referred_email, referred_first_name, referred_last_name) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-0000000000b1', 'dana@example.org', 'Dana', 'Deleted'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-0000000000d1', 'fay@example.org', 'Fay', 'Friend');
insert into public.memberships (person_id, join_emails) values
  ('10000000-0000-0000-0000-0000000000b1', false),
  ('10000000-0000-0000-0000-0000000000e1', false),
  ('10000000-0000-0000-0000-0000000000d2', false),
  ('10000000-0000-0000-0000-0000000000d1', true),
  ('10000000-0000-0000-0000-0000000000f1', true);
select t.ok('setup: Bob referred Dana, Dana referred Fay', (select count(*) = 2 from public.referrals where referred_id is not null));

insert into public.tags (id, name) values ('40000000-0000-0000-0000-000000000001', 'Volunteer');
select t.as_admin();
select public.tag_members('40000000-0000-0000-0000-000000000001',
  array['10000000-0000-0000-0000-0000000000d1', '10000000-0000-0000-0000-0000000000b1']::uuid[]);
select public.edit_note(public.add_note('10000000-0000-0000-0000-0000000000d1', 'Likes gardening'), 'Likes gardening a lot');
select public.add_note('10000000-0000-0000-0000-0000000000b1', 'Bob''s note');
select public.unsubscribe_member('10000000-0000-0000-0000-0000000000d1');
reset role;

insert into public.subscriptions (id, person_id, paypal_subscription_id, paypal_plan_id, status) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-0000000000d1', 'I-DANA', 'P-1', 'cancelled');
insert into public.join_requests (subscription_id, first_name, last_name, email) values
  ('20000000-0000-0000-0000-000000000001', 'Dana', 'Deleted', 'dana@example.org');
insert into public.payments (person_id, subscription_id, kind, amount_cents, currency, paid_at, paypal_transaction_id) values
  ('10000000-0000-0000-0000-0000000000d1', '20000000-0000-0000-0000-000000000001', 'payment', 5000, 'CAD', now(), 'SALE-D1'),
  ('10000000-0000-0000-0000-0000000000d1', '20000000-0000-0000-0000-000000000001', 'refund', -1000, 'CAD', now(), 'REF-D1'),
  ('10000000-0000-0000-0000-0000000000b1', null, 'payment', 2500, 'CAD', now(), 'SALE-B1');

insert into public.automatic_emails (id, name, state, trigger, mode, subject, published_at)
values ('50000000-0000-0000-0000-000000000001', 'Welcome', 'published', 'join_any', 'auto', 'Hi', now());
insert into public.email_occurrences (id, automatic_email_id, key, trigger, person_id, event_at, due_on) values
  ('51000000-0000-0000-0000-0000000000d1', '50000000-0000-0000-0000-000000000001', 'test:dana', 'join_any', '10000000-0000-0000-0000-0000000000d1', now(), current_date),
  ('51000000-0000-0000-0000-0000000000b1', '50000000-0000-0000-0000-000000000001', 'test:bob', 'join_any', '10000000-0000-0000-0000-0000000000b1', now(), current_date);
insert into public.email_sends (id, occurrence_id, automatic_email_id, person_id, due_on, status, sent_at) values
  ('52000000-0000-0000-0000-0000000000d1', '51000000-0000-0000-0000-0000000000d1', '50000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-0000000000d1', current_date, 'sent', now()),
  ('52000000-0000-0000-0000-0000000000b1', '51000000-0000-0000-0000-0000000000b1', '50000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-0000000000b1', current_date, 'sent', now());

insert into public.survey_invites (id, person_id, survey_id, version_id, send_id)
select '53000000-0000-0000-0000-0000000000d1', '10000000-0000-0000-0000-0000000000d1', v.survey_id, v.id, '52000000-0000-0000-0000-0000000000d1'
from public.survey_versions v join public.surveys s on s.id = v.survey_id where s.slug = 'community' and v.number = 1;
insert into public.survey_responses (id, survey_id, invite_id, person_id, version_id, source)
select '54000000-0000-0000-0000-0000000000d1', i.survey_id, i.id, i.person_id, i.version_id, 'email' from public.survey_invites i;
insert into public.survey_events (invite_id, response_id, kind)
values ('53000000-0000-0000-0000-0000000000d1', '54000000-0000-0000-0000-0000000000d1', 'link_opened');
-- The intake form, with the address as they typed it; its trigger makes a survey response too.
insert into public.intake_submissions (submission_id, first_name, last_name, email, form_source, answers) values
  ('55000000-0000-0000-0000-0000000000d1', 'Dana', 'Deleted', 'Dana@Example.org', 'sdc-members', '{"hopes": "To meet people"}'),
  ('55000000-0000-0000-0000-0000000000b1', 'Bob', 'Referrer', 'bob@example.org', 'sdc-members', '{"hopes": "To help"}');
select t.ok('setup: intake answers are survey responses', (select count(*) = 2 from public.survey_responses where source = 'intake_form'));
insert into public.page_visits (person_id, key_id, page_key, total_ms, active_ms, left_via, "from") values
  (gen_random_uuid(), 'dana@example.org', 'welcome', 10, 5, 'next', 'sdc-members'),
  (gen_random_uuid(), 'bob@example.org', 'welcome', 10, 5, 'next', 'sdc-members');

-- ---------- Cal: cancelled with a reason, bounced, never unsubscribed ----------
select public.end_membership('10000000-0000-0000-0000-0000000000d2', 'member', 'Moving away');
update public.people set bounced_at = now(), bounce_detail = 'mailbox full' where id = '10000000-0000-0000-0000-0000000000d2';

select t.ok('setup: notifications name them', (select count(*) >= 4 from public.admin_notifications
  where data::text like '%Dana Deleted%' or data::text like '%Cal Cancelled%'));
select t.ok('setup: Dana has rows everywhere', t.left_behind('10000000-0000-0000-0000-0000000000d1') >= 14);

create table t.before as
select (select unsubscribe_token from public.people where id = '10000000-0000-0000-0000-0000000000d1') as dana_token,
       (select count(*) from public.payments) as payments,
       (select sum(amount_cents) from public.payments) as total,
       t.left_behind('10000000-0000-0000-0000-0000000000b1') as bob_rows,
       (select count(*) from public.survey_responses) as responses,
       (select count(*) from public.admin_notifications) as notifications;
grant select on t.before to public;

-- ---------- who may ----------
set role anon;
select t.ok('anon: delete_people', t.refused($$select public.delete_people(array['10000000-0000-0000-0000-0000000000d1']::uuid[])$$));
reset role;
select t.sign_in('00000000-0000-0000-0000-0000000000e1');
select t.ok('signed-in non-admin: delete_people', t.refused($$select public.delete_people(array['10000000-0000-0000-0000-0000000000d1']::uuid[])$$));
reset role;
select t.ok('nothing was deleted by the refused calls', (select count(*) = 0 from public.people where deleted_at is not null));

select t.as_admin();
select t.ok('more than 200 ids is refused', t.raises(
  $$select public.delete_people(array(select gen_random_uuid() from generate_series(1, 201)))$$, '22023'));
select t.ok('an empty list deletes nobody', public.delete_people('{}') = 0);
select t.ok('null deletes nobody', public.delete_people(null) = 0);

-- ---------- the delete: two people; an admin, yourself, a stranger and a repeat are skipped ----------
select t.ok('counts only the people deleted', public.delete_people(array[
  '10000000-0000-0000-0000-0000000000d1', '10000000-0000-0000-0000-0000000000d2',
  '10000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-0000000000a2',
  '10000000-0000-0000-0000-0000000000d1', gen_random_uuid()]::uuid[]) = 2);
reset role;

select t.ok('yourself and the other admin are untouched', (select count(*) = 2 from public.people p join public.admins a on a.person_id = p.id
  where p.deleted_at is null and p.email in ('admin@example.org', 'bea@example.org') and p.full_name is not null));
select t.ok('the caller is still signed in as themselves', (select user_id = '00000000-0000-0000-0000-0000000000a1'
  from public.people where id = '10000000-0000-0000-0000-0000000000a1'));

select t.ok('nothing refers to Dana', t.left_behind('10000000-0000-0000-0000-0000000000d1') = 0);
select t.ok('nothing refers to Cal', t.left_behind('10000000-0000-0000-0000-0000000000d2') = 0);
select t.ok('note history went with the note', (select count(*) = 0 from public.member_note_revisions where body like 'Likes gardening%'));
select t.ok('survey events went with the invite', (select count(*) = 0 from public.survey_events));
select t.ok('intake submission, join request and page visits by address are gone', (select
  (select count(*) from public.intake_submissions where lower(email) = 'dana@example.org') +
  (select count(*) from public.join_requests where email = 'dana@example.org') +
  (select count(*) from public.page_visits where key_id = 'dana@example.org') = 0));
select t.ok('only their survey responses went', (select count(*) = b.responses - 2 from public.survey_responses, t.before b group by b.responses));
select t.ok('no survey response keeps their address', (select count(*) = 0 from public.survey_responses where lower(email) = 'dana@example.org'));

select t.ok('the tombstone', (select first_name is null and last_name is null and full_name is null
    and email = 'deleted+10000000-0000-0000-0000-0000000000d1@invalid' and user_id is null
    and unsubscribed_at is null and unsubscribe_reason is null and bounced_at is null and bounce_detail is null
    and deleted_at is not null
  from public.people where id = '10000000-0000-0000-0000-0000000000d1'));
select t.ok('a bounced person''s tombstone has no bounce', (select bounced_at is null and bounce_detail is null and deleted_at is not null
  from public.people where id = '10000000-0000-0000-0000-0000000000d2'));

select t.ok('payments still theirs', (select count(*) = 2 from public.payments where person_id = '10000000-0000-0000-0000-0000000000d1'));
select t.ok('subscription still theirs', (select person_id = '10000000-0000-0000-0000-0000000000d1' and status = 'cancelled'
  from public.subscriptions where id = '20000000-0000-0000-0000-000000000001'));
select t.ok('payment count and total unchanged', (select (select count(*) from public.payments) = b.payments
  and (select sum(amount_cents) from public.payments) = b.total from t.before b));
select t.ok('a people row can''t be hard-deleted while payments point at it',
  t.raises($$delete from public.people where id = '10000000-0000-0000-0000-0000000000d1'$$, '23503'));

select t.ok('old unsubscribe token finds nobody', (select public.unsubscribe_by_token(b.dana_token) is null from t.before b));
select t.ok('old token can''t resubscribe', (select public.resubscribe_by_token(b.dana_token) is null from t.before b));
select t.ok('old token can''t cancel', (select public.cancel_by_token(b.dana_token) = 'not_found' from t.before b));
select t.ok('old token isn''t a refer link', (select count(*) = 0 from t.before b, public.referrer_by_token(b.dana_token)));
select t.ok('they can''t sign in', not public.can_sign_in('dana@example.org', 'member'));

select t.ok('unsubscribed: on the suppression list', (select reason = 'unsubscribed' from public.suppressed_emails
  where email_hash = public.email_hash('dana@example.org')));
select t.ok('never unsubscribed: not on it', (select count(*) = 0 from public.suppressed_emails
  where email_hash = public.email_hash('cal@example.org')));

select t.ok('the referral they made is gone', (select count(*) = 0 from public.referrals where id = '30000000-0000-0000-0000-000000000002'));
select t.ok('the friend they referred is still a member', (select count(*) = 1 from public.memberships where person_id = '10000000-0000-0000-0000-0000000000f1'));
select t.ok('the friend keeps their join', (select count(*) = 1 from public.member_events
  where person_id = '10000000-0000-0000-0000-0000000000f1' and kind = 'joined' and referral_id is null));
select t.ok('where they were the friend: kept, without them', (select referrer_id = '10000000-0000-0000-0000-0000000000b1'
    and referred_id is null and referred_first_name is null and referred_last_name is null
  from public.referrals where id = '30000000-0000-0000-0000-000000000001'));

select t.ok('no notification names them', (select count(*) = 0 from public.admin_notifications
  where data::text like '%Dana%' or data::text like '%Cal %' or data::text like '%Moving away%'));
select t.ok('notifications are kept', (select count(*) = b.notifications from public.admin_notifications, t.before b group by b.notifications));
select t.ok('as the referrer in someone else''s join', (select data -> 'referrer' ->> 'name' = 'Deleted person' and data -> 'person' ->> 'name' = 'Fay Friend'
  from public.admin_notifications where type = 'referralJoins' and data -> 'person' ->> 'id' = '10000000-0000-0000-0000-0000000000f1'));

select t.ok('Bob''s rows are all still there', (select t.left_behind('10000000-0000-0000-0000-0000000000b1') = b.bob_rows from t.before b));
select t.ok('Bob keeps his note, tag, email, payment, intake answers and visit', (select
  (select count(*) from public.member_notes where person_id = '10000000-0000-0000-0000-0000000000b1') = 1
  and (select count(*) from public.member_tags where person_id = '10000000-0000-0000-0000-0000000000b1') = 1
  and (select count(*) from public.email_sends where person_id = '10000000-0000-0000-0000-0000000000b1') = 1
  and (select count(*) from public.payments where person_id = '10000000-0000-0000-0000-0000000000b1') = 1
  and (select count(*) from public.intake_submissions where email = 'bob@example.org') = 1
  and (select count(*) from public.page_visits where key_id = 'bob@example.org') = 1));
select t.ok('the tag itself stays', (select count(*) = 1 from public.tags));
select t.ok('the automatic email itself stays', (select count(*) = 1 from public.automatic_emails));

-- ---------- again: safe, and nothing more goes ----------
create table t.after as select (select count(*) from public.people where deleted_at is not null) as deleted,
  (select deleted_at from public.people where id = '10000000-0000-0000-0000-0000000000d1') as dana_deleted_at,
  (select unsubscribe_token from public.people where id = '10000000-0000-0000-0000-0000000000d1') as dana_token;
grant select on t.after to public;
select t.as_admin();
select t.ok('deleting twice deletes nobody', public.delete_people(array[
  '10000000-0000-0000-0000-0000000000d1', '10000000-0000-0000-0000-0000000000d2']::uuid[]) = 0);
select t.ok('a tombstone can''t be tagged', public.tag_members('40000000-0000-0000-0000-000000000001',
  array['10000000-0000-0000-0000-0000000000d1']::uuid[]) = 0);
select public.unsubscribe_member('10000000-0000-0000-0000-0000000000d1');
select t.ok('a tombstone can''t be given a note', public.add_note('10000000-0000-0000-0000-0000000000d1', 'Too late') is null);
select t.ok('a tombstone can''t be made a referrer', public.add_referral('10000000-0000-0000-0000-0000000000d1', 'gus@example.org', 'Gus Guest') is null);
select t.ok('a note for someone who isn''t a person is still an error', t.raises(
  $$select public.add_note('10000000-0000-0000-0000-00000000dead', 'Nobody')$$, '23503'));
select t.ok('a referral by someone who isn''t a person is still an error', t.raises(
  $$select public.add_referral('10000000-0000-0000-0000-00000000dead', 'gus@example.org')$$, '23503'));
select t.ok('notes and referrals still work for everyone else',
  public.add_note('10000000-0000-0000-0000-0000000000b1', 'Bob''s second note') is not null
  and public.add_referral('10000000-0000-0000-0000-0000000000b1', 'gus@example.org', 'Gus Guest') is not null
  and public.add_referral('10000000-0000-0000-0000-0000000000b1', 'gus@example.org', 'Gus Guest') is null);
reset role;
select t.ok('no note or referral was written for the tombstone', (select
  (select count(*) from public.member_notes where body = 'Too late') +
  (select count(*) from public.referrals where referrer_id = '10000000-0000-0000-0000-0000000000d1') = 0));
select t.ok('the second delete changed nothing', (select p.deleted_at = a.dana_deleted_at and p.unsubscribe_token = a.dana_token
  and (select count(*) from public.people where deleted_at is not null) = a.deleted
  from public.people p, t.after a where p.id = '10000000-0000-0000-0000-0000000000d1'));
select t.ok('a tombstone can''t be unsubscribed', (select unsubscribed_at is null from public.people where id = '10000000-0000-0000-0000-0000000000d1')
  and t.left_behind('10000000-0000-0000-0000-0000000000d1') = 0);

-- ---------- a late PayPal event for a deleted person ----------
insert into public.payments (person_id, subscription_id, kind, amount_cents, currency, paid_at, paypal_transaction_id)
values ('10000000-0000-0000-0000-0000000000d1', '20000000-0000-0000-0000-000000000001', 'refund', -500, 'CAD', now(), 'REF-D2');
select t.ok('notifies without the placeholder address', (select count(*) = 1 from public.admin_notifications
  where type = 'refunds' and data ->> 'amount' = '500' and data -> 'person' ->> 'name' = 'Deleted person'));

-- ---------- the address again: a new person ----------
select t.as_admin();
select t.ok('add_member: added', public.add_member('dana@example.org', 'Dana Again') = 'added');
reset role;
create temp table readded as select id as person_id from public.people where email = 'dana@example.org';
select t.ok('a fresh person, not the tombstone', (select r.person_id <> '10000000-0000-0000-0000-0000000000d1'
    and p.email = 'dana@example.org' and p.full_name = 'Dana Again' and p.deleted_at is null
  from readded r join public.people p on p.id = r.person_id));
select t.ok('starts unsubscribed, because they were', (select p.unsubscribed_at is not null and p.unsubscribe_reason = 'imported'
  from readded r join public.people p on p.id = r.person_id));
select t.ok('with none of the old history', (select
  (select count(*) from public.member_notes n where n.person_id = r.person_id) +
  (select count(*) from public.member_tags mt where mt.person_id = r.person_id) +
  (select count(*) from public.payments pay where pay.person_id = r.person_id) = 0 from readded r));
select t.ok('the old payments stay with the tombstone', (select count(*) = 3 from public.payments where person_id = '10000000-0000-0000-0000-0000000000d1'));
-- membership_started links a referral made for this address that nobody has taken (as it always has).
select t.ok('Bob''s referral links to the new person', (select referred_id = r.person_id
  from public.referrals, readded r where id = '30000000-0000-0000-0000-000000000001'));

-- Through the join page: begin_join and complete_join.
select t.ok('join starts for a deleted person''s address', public.begin_join('I-CAL', 'P-1', (select id from public.tiers order by position limit 1),
  'Cal', 'Back', 'cal@example.org'));
select t.ok('join completes', public.complete_join('I-CAL') = 'joined');
select t.ok('as a new person, subscribed', (select count(*) = 1 from public.people p join public.memberships m on m.person_id = p.id
  where p.email = 'cal@example.org' and p.id <> '10000000-0000-0000-0000-0000000000d2' and p.deleted_at is null and p.unsubscribed_at is null));

-- ---------- Undo of Add person is remove_member: only the membership the add made comes off ----------
-- Olu was here already, with a note, a tag and intake answers. Ines only ever filled in the intake form.
select t.as_admin();
select public.add_note('10000000-0000-0000-0000-0000000000c1', 'Olu''s note');
select public.tag_members('40000000-0000-0000-0000-000000000001', array['10000000-0000-0000-0000-0000000000c1']::uuid[]);
reset role;
insert into public.intake_submissions (submission_id, first_name, last_name, email, form_source, answers) values
  ('55000000-0000-0000-0000-0000000000c1', 'Olu', 'Old', 'old@example.org', 'sdc-members', '{"hopes": "To garden"}'),
  ('55000000-0000-0000-0000-0000000000c2', 'Ines', 'Intake', 'ines@example.org', 'sdc-members', '{"hopes": "To learn"}');
select t.ok('setup: nobody is Ines yet', (select count(*) = 0 from public.people where email = 'ines@example.org'));
create function t.kept(p_email text) returns integer language sql as $$
  select ((select count(*) from public.intake_submissions where email = p_email)
    + (select count(*) from public.survey_responses where email = p_email and source = 'intake_form'))::integer
$$;
select t.ok('setup: each has intake answers and the survey response made from them', t.kept('old@example.org') = 2 and t.kept('ines@example.org') = 2);

select t.as_admin();
select t.ok('someone already here, not a member: added', public.add_member('old@example.org', 'Someone Else') = 'added');
select t.ok('someone only the intake form knew: added', public.add_member('ines@example.org', 'Ines Intake') = 'added');
select t.ok('already a member: says so', public.add_member(' Bob@Example.org ', 'Bob') = 'already_member');
select t.ok('add_members still answers per row', (select array_agg(result order by email) = array['already_member', 'invalid_email', 'added']
  from public.add_members('[{"email": "zed@example.org", "full_name": "Zed Z"}, {"email": "ines@example.org"}, {"email": "nope"}]'::jsonb)));
select public.remove_member('10000000-0000-0000-0000-0000000000c1');
select public.remove_member((select id from public.people where email = 'ines@example.org'));
reset role;
select t.ok('undoing an add takes the membership off', (select count(*) = 0 from public.memberships m join public.people p on p.id = m.person_id
  where p.email in ('old@example.org', 'ines@example.org')));
select t.ok('someone already here keeps their name, note and tag', (select deleted_at is null and full_name = 'Olu Old'
    and (select count(*) from public.member_notes n where n.person_id = p.id and n.body = 'Olu''s note') = 1
    and (select count(*) from public.member_tags mt where mt.person_id = p.id) = 1
  from public.people p where id = '10000000-0000-0000-0000-0000000000c1'));
select t.ok('and their intake answers and survey response', t.kept('old@example.org') = 2);
select t.ok('someone only the intake form knew keeps theirs too', t.kept('ines@example.org') = 2
  and (select deleted_at is null from public.people where email = 'ines@example.org'));

-- ---------- a join waiting on PayPal survives the delete ----------
insert into public.people (id, email, first_name, last_name) values
  ('10000000-0000-0000-0000-0000000000f2', 'kit@example.org', 'Kit', 'Comeback');
insert into public.memberships (person_id, join_emails) values ('10000000-0000-0000-0000-0000000000f2', false);
select public.end_membership('10000000-0000-0000-0000-0000000000f2', 'member');
select t.ok('setup: a cancelled member starts a join', public.begin_join('I-KIT', 'P-1', (select id from public.tiers order by position limit 1),
  'Kit', 'Comeback', 'kit@example.org'));
select t.ok('setup: it waits on PayPal, with no person', (select status = 'pending' and person_id is null
  from public.subscriptions where paypal_subscription_id = 'I-KIT'));
select t.as_admin();
select t.ok('they are deleted', public.delete_people(array['10000000-0000-0000-0000-0000000000f2']::uuid[]) = 1);
reset role;
create table t.kit as select * from public.people where id = '10000000-0000-0000-0000-0000000000f2';
select t.ok('the join waiting on PayPal is kept', (select count(*) = 1 from public.join_requests j
  join public.subscriptions s on s.id = j.subscription_id where s.paypal_subscription_id = 'I-KIT' and j.email = 'kit@example.org'));
select t.ok('they approve in PayPal: joined', public.complete_join('I-KIT') = 'joined');
select t.ok('as a new person with a membership, who the subscription belongs to', (select count(*) = 1
  from public.people p join public.memberships m on m.person_id = p.id
  join public.subscriptions s on s.person_id = p.id and s.paypal_subscription_id = 'I-KIT' and s.status = 'active'
  where p.email = 'kit@example.org' and p.id <> '10000000-0000-0000-0000-0000000000f2' and p.deleted_at is null and p.full_name = 'Kit Comeback'));
select t.ok('the tombstone is unchanged', (select p is not distinct from k from public.people p, t.kit k
  where p.id = '10000000-0000-0000-0000-0000000000f2') and t.left_behind('10000000-0000-0000-0000-0000000000f2') = 0);

-- ---------- nobody PayPal is still charging is deleted ----------
insert into public.people (id, email, first_name, last_name) values
  ('10000000-0000-0000-0000-000000000071', 'pia@example.org', 'Pia', 'Paid'),
  ('10000000-0000-0000-0000-000000000072', 'quin@example.org', 'Quin', 'Paying');
insert into public.memberships (person_id, join_emails) values
  ('10000000-0000-0000-0000-000000000071', false), ('10000000-0000-0000-0000-000000000072', false);
insert into public.subscriptions (id, person_id, paypal_subscription_id, paypal_plan_id, status) values
  ('20000000-0000-0000-0000-000000000071', '10000000-0000-0000-0000-000000000071', 'I-PIA', 'P-1', 'active'),
  ('20000000-0000-0000-0000-000000000072', '10000000-0000-0000-0000-000000000072', 'I-QUIN', 'P-1', 'active');
create function t.quin_status(p_status text) returns void language sql security definer as $$
  update public.subscriptions set status = p_status where id = '20000000-0000-0000-0000-000000000072'
$$;
grant execute on function t.quin_status(text) to public;
select t.as_admin();
select t.ok('paying: skipped, both', public.delete_people(array[
  '10000000-0000-0000-0000-000000000071', '10000000-0000-0000-0000-000000000072']::uuid[]) = 0);
reset role;
-- What the app does first: stops PayPal, then end_paid_membership.
select public.end_paid_membership('20000000-0000-0000-0000-000000000071', '10000000-0000-0000-0000-0000000000a1', 'admin');
select t.ok('setup: stopping payments leaves the subscription cancelled', (select status = 'cancelled'
  from public.subscriptions where id = '20000000-0000-0000-0000-000000000071'));
select t.as_admin();
select t.ok('payments stopped: deleted; still paying: skipped and not counted', public.delete_people(array[
  '10000000-0000-0000-0000-000000000071', '10000000-0000-0000-0000-000000000072']::uuid[]) = 1);
select t.quin_status('pending');
select t.ok('pending: skipped', public.delete_people(array['10000000-0000-0000-0000-000000000072']::uuid[]) = 0);
select t.quin_status('payment_problem');
select t.ok('payment problem: skipped', public.delete_people(array['10000000-0000-0000-0000-000000000072']::uuid[]) = 0);
select t.quin_status('suspended');
select t.ok('suspended: skipped', public.delete_people(array['10000000-0000-0000-0000-000000000072']::uuid[]) = 0);
select t.quin_status('cancelling');
select t.ok('cancelling: skipped', public.delete_people(array['10000000-0000-0000-0000-000000000072']::uuid[]) = 0);
reset role;
select t.ok('the one whose payments stopped is a tombstone', (select deleted_at is not null and full_name is null
  from public.people where id = '10000000-0000-0000-0000-000000000071'));
select t.ok('the one still paying is untouched', (select p.deleted_at is null and p.full_name = 'Quin Paying' and p.email = 'quin@example.org'
    and (select count(*) from public.memberships m where m.person_id = p.id) = 1
    and (select count(*) from public.member_events e where e.person_id = p.id) >= 1
  from public.people p where p.id = '10000000-0000-0000-0000-000000000072'));

select 'ALL DELETE PEOPLE TESTS PASSED';
