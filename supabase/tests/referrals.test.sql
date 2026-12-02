\set ON_ERROR_STOP 1
-- Referral rules: supabase/migrations/20261120000000_referrals.sql, docs/backend/referrals.md.
-- Referral backend tests. Run after replay.sh. Every check raises on failure.
create schema t; create or replace function t.eq(label text, got anyelement, want anyelement) returns void language plpgsql as $$
begin
  if got is distinct from want then raise exception 'FAIL %: got %, want %', label, got, want; end if;
  raise notice 'ok  %', label;
end $$;

-- ---------- fixture ----------
insert into public.people (id, email, first_name, last_name, unsubscribe_token) values
  ('00000000-0000-0000-0000-00000000000a', 'amara@example.org', 'Amara', 'Okafor', '10000000-0000-0000-0000-00000000000a'),
  ('00000000-0000-0000-0000-00000000000b', 'bea@example.org', 'Bea', 'Ng', '10000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000c', 'carl@example.org', 'Carl', null, '10000000-0000-0000-0000-00000000000c'),
  ('00000000-0000-0000-0000-00000000000d', 'lee@example.org', 'Lee', null, '10000000-0000-0000-0000-00000000000d'),
  ('00000000-0000-0000-0000-00000000000e', 'unsub@example.org', 'Una', null, '10000000-0000-0000-0000-00000000000e'),
  ('00000000-0000-0000-0000-00000000000f', 'bounce@example.org', 'Bo', null, '10000000-0000-0000-0000-00000000000f');
update public.people set unsubscribed_at = now(), unsubscribe_reason = 'self' where email = 'unsub@example.org';
update public.people set bounced_at = now(), bounce_detail = 'hard' where email = 'bounce@example.org';
insert into public.suppressed_emails (email_hash, reason) values (public.email_hash('gone@example.org'), 'deleted');
insert into public.memberships (person_id, joined_at, join_emails) values
  ('00000000-0000-0000-0000-00000000000a', now() - interval '1 year', false),
  ('00000000-0000-0000-0000-00000000000b', now() - interval '1 year', false),
  ('00000000-0000-0000-0000-00000000000d', now() - interval '1 year', false);
grant usage on schema t to anon; grant execute on all functions in schema t to anon;

\set amara '''10000000-0000-0000-0000-00000000000a'''
\set bea '''10000000-0000-0000-0000-00000000000b'''

-- ---------- as the public (no sign-in) ----------
set role anon;

select t.eq('page: member token gives first name', (select first_name from public.referral_page(:amara)), 'Amara');
select t.eq('page: unknown token gives no row', (select count(*) from public.referral_page(gen_random_uuid())), 0::bigint);
select t.eq('page: non-member token gives no row', (select count(*) from public.referral_page('10000000-0000-0000-0000-00000000000c')), 0::bigint);

select t.eq('unknown token', (select status from public.refer_friend(gen_random_uuid(), 'Sam', 'sam@example.org', true)), 'unknown_link');
select t.eq('non-member token', (select status from public.refer_friend('10000000-0000-0000-0000-00000000000c', 'Sam', 'sam@example.org', true)), 'unknown_link');
select t.eq('null token', (select status from public.refer_friend(null, 'Sam', 'sam@example.org', true)), 'unknown_link');

select t.eq('empty name', (select status from public.refer_friend(:amara, '   ', 'sam@example.org', true)), 'invalid_name');
select t.eq('url in name', (select status from public.refer_friend(:amara, 'Win http://evil.example', 'sam@example.org', true)), 'invalid_name');
select t.eq('slash-free url in name', (select status from public.refer_friend(:amara, 'visit evil.example:8080', 'sam@example.org', true)), 'invalid_name');
select t.eq('email in name', (select status from public.refer_friend(:amara, 'sam@evil.example', 'sam@example.org', true)), 'invalid_name');
select t.eq('markup in name', (select status from public.refer_friend(:amara, '<b>Sam</b>', 'sam@example.org', true)), 'invalid_name');
select t.eq('newline in name', (select status from public.refer_friend(:amara, E'Sam\u0007', 'sam@example.org', true)), 'invalid_name');
select t.eq('right-to-left override in name', (select status from public.refer_friend(:amara, E'Sam \u202Emoc.live', 'sam@example.org', true)), 'invalid_name');
select t.eq('zero-width space in name', (select status from public.refer_friend(:amara, E'Sa\u200Bm', 'sam@example.org', true)), 'invalid_name');
select t.eq('81-char name', (select status from public.refer_friend(:amara, repeat('a', 81), 'sam@example.org', true)), 'invalid_name');
select t.eq('bad email', (select status from public.refer_friend(:amara, 'Sam', 'sam@example', true)), 'invalid_email');
select t.eq('two addresses in one', (select status from public.refer_friend(:amara, 'Sam', 'bob@evil.example,x', true)), 'invalid_email');
select t.eq('quotes in address', (select status from public.refer_friend(:amara, 'Sam', '"bob"@example.org', true)), 'invalid_email');
select t.eq('odd domain', (select status from public.refer_friend(:amara, 'Sam', 'bob@exa_mple.org', true)), 'invalid_email');
select t.eq('long email', (select status from public.refer_friend(:amara, 'Sam', repeat('a', 250) || '@x.org', true)), 'invalid_email');
select t.eq('own email, any case and spacing', (select status from public.refer_friend(:amara, 'Me', '  AMARA@Example.org ', true)), 'own_email');

select t.eq('nothing recorded by failures', (select count(*) from public.referrals), 0::bigint);
reset role;
select t.eq('nothing recorded by failures (as owner)', (select count(*) from public.referrals), 0::bigint);
set role anon;

-- New referral, email them
create temp table r1 as select * from public.refer_friend(:amara, '  Sam   Rivera ', 'Sam@Example.org', true);
select t.eq('new + email: emailed', (select status from r1), 'emailed');
select t.eq('new + email: first name', (select friend_name from r1), 'Sam');
select t.eq('new + email: has referral id', (select referral_id is not null from r1), true);
select t.eq('new + email: no referred_on', (select referred_on from r1), null::timestamptz);

-- Repeat: same link, never another email
create temp table r2 as select * from public.refer_friend(:amara, 'Sammy', 'sam@example.org', true);
select t.eq('repeat: message', (select status from r2), 'message');
select t.eq('repeat: same referral', (select referral_id from r2), (select referral_id from r1));
select t.eq('repeat: has referred_on', (select referred_on is not null from r2), true);

-- New referral, send it myself (asking for an email afterwards: "link copied, then Send invite" below)
create temp table r3 as select * from public.refer_friend(:amara, 'Priya', 'priya@example.org', false);
select t.eq('new + self: message', (select status from r3), 'message');
select t.eq('new + self: no referred_on', (select referred_on from r3), null::timestamptz);

-- Can't be emailed: same answer, no invite
select t.eq('already a member: emailed', (select status from public.refer_friend(:amara, 'Lee', 'lee@example.org', true)), 'emailed');
select t.eq('unsubscribed: emailed', (select status from public.refer_friend(:amara, 'Una', 'UNSUB@example.org', true)), 'emailed');
select t.eq('bounced: emailed', (select status from public.refer_friend(:amara, 'Bo', 'bounce@example.org', true)), 'emailed');
select t.eq('suppressed: emailed', (select status from public.refer_friend(:amara, 'Gone', 'gone@example.org', true)), 'emailed');
select t.eq('a name with apostrophe, hyphen and dot', (select status from public.refer_friend(:amara, 'Siobhán O''Brien-Smith Jr.', 'sio@example.org', true)), 'emailed');

-- The public can't read referrals or call the internal lookup
select t.eq('anon reads no referrals', (select count(*) from public.referrals), 0::bigint);
do $$ begin
  perform public.referrer_by_token('10000000-0000-0000-0000-00000000000a');
  raise exception 'FAIL anon called referrer_by_token';
exception when insufficient_privilege then raise notice 'ok  anon cannot call referrer_by_token';
end $$;
reset role;

select t.eq('invites queued: only sam and sio', (select string_agg(referred_email, ',' order by referred_email) from public.referrals where invite_requested_at is not null), 'sam@example.org,sio@example.org');
select t.eq('names split and stored', (select referred_first_name || '|' || referred_last_name from public.referrals where referred_email = 'sam@example.org'), 'Sam|Rivera');
select t.eq('repeat kept the first name given', (select referred_first_name from public.referrals where referred_email = 'sam@example.org'), 'Sam');
select t.eq('referred_someone event per referral', (select count(*) from public.member_events where kind = 'referred_someone'), (select count(*) from public.referrals));
select t.eq('7 referrals so far', (select count(*) from public.referrals), 7::bigint);

-- ---------- daily limit ----------
set role anon;
select t.eq('8th..10th allowed', (select count(*) from generate_series(8, 10) i, public.refer_friend(:amara, 'F' || i, 'f' || i || '@example.org', false) r where r.status = 'message'), 3::bigint);
select t.eq('11th refused', (select status from public.refer_friend(:amara, 'F11', 'f11@example.org', true)), 'limit');
select t.eq('repeat still works at the limit', (select status from public.refer_friend(:amara, 'Sam', 'sam@example.org', true)), 'message');
select t.eq('another referrer is unaffected', (select status from public.refer_friend(:bea, 'Sam', 'sam@example.org', true)), 'emailed');
reset role;
select t.eq('a friend is emailed once, whoever refers them', (select count(invite_requested_at) from public.referrals where referred_email = 'sam@example.org'), 1::bigint);
select t.eq('the second referrer still gets their own referral', (select count(*) from public.referrals where referred_email = 'sam@example.org'), 2::bigint);
set role anon;
reset role;
update public.referrals set created_at = created_at - interval '25 hours' where referrer_id = '00000000-0000-0000-0000-00000000000a';
set role anon;
select t.eq('limit resets after a day', (select status from public.refer_friend(:amara, 'F11', 'f11@example.org', false)), 'message');
reset role;

-- ---------- the friend's link on the intake form ----------
\set answers '''{"topics": []}'''
\set bea_sam '(select id from public.referrals where referrer_id = ''00000000-0000-0000-0000-00000000000b'' and referred_email = ''sam@example.org'')'
set role anon;
select public.submit_intake('20000000-0000-0000-0000-000000000001', 'Sam', 'Rivera', 'sam.r@example.org', 'sdc-members', :answers, (select referral_id from r1));
select public.submit_intake('20000000-0000-0000-0000-000000000002', 'X', 'Y', 'x@example.org', 'sdc-members', :answers, gen_random_uuid());
select public.submit_intake(p_submission_id => '20000000-0000-0000-0000-000000000003', p_first_name => 'Old', p_last_name => 'Caller', p_email => 'old@example.org', p_form_source => 'ride-for-refuage', p_answers => :answers);
-- retry of submission 1 without the link
select public.submit_intake('20000000-0000-0000-0000-000000000001', 'Sam', 'Rivera', 'sam.r@example.org', 'sdc-members', :answers);
reset role;
select t.eq('link recorded', (select referral_id from public.intake_submissions where submission_id = '20000000-0000-0000-0000-000000000001'), (select referral_id from r1));
select t.eq('unknown link ignored', (select referral_id from public.intake_submissions where submission_id = '20000000-0000-0000-0000-000000000002'), null::uuid);
select t.eq('old callers still work', (select count(*) from public.intake_submissions where submission_id = '20000000-0000-0000-0000-000000000003'), 1::bigint);

-- ---------- joining completes a referral ----------
-- Sam was referred at sam@ by Amara (earlier) and Bea (later), used Amara's link, and joins at sam.r@.
insert into public.people (id, email, first_name) values ('00000000-0000-0000-0000-000000000051', 'sam.r@example.org', 'Sam');
insert into public.memberships (person_id) values ('00000000-0000-0000-0000-000000000051');
select t.eq('link wins even with another address', (select referrer_id from public.referrals where referred_id = '00000000-0000-0000-0000-000000000051'), '00000000-0000-0000-0000-00000000000a'::uuid);
select t.eq('referral_joined for the referrer', (select count(*) from public.member_events where kind = 'referral_joined' and person_id = '00000000-0000-0000-0000-00000000000a'), 1::bigint);
select t.eq('joined carries the referral', (select referral_id from public.member_events where kind = 'joined' and person_id = '00000000-0000-0000-0000-000000000051'), (select referral_id from r1));

-- Without a link: the earliest referral of their address (Bea's sam@ is the only open one left).
insert into public.people (id, email, first_name) values ('00000000-0000-0000-0000-000000000052', 'sam@example.org', 'Sam');
insert into public.memberships (person_id) values ('00000000-0000-0000-0000-000000000052');
select t.eq('no link: earliest open referral by email', (select referrer_id from public.referrals where referred_id = '00000000-0000-0000-0000-000000000052'), '00000000-0000-0000-0000-00000000000b'::uuid);

-- Priya: referred by Amara, then Bea; no link; joins: Amara (earliest).
insert into public.referrals (referrer_id, referred_email, created_at) values ('00000000-0000-0000-0000-00000000000b', 'priya@example.org', now());
insert into public.people (id, email, first_name) values ('00000000-0000-0000-0000-000000000053', 'priya@example.org', 'Priya');
insert into public.memberships (person_id) values ('00000000-0000-0000-0000-000000000053');
select t.eq('two referrers, no link: earliest wins', (select referrer_id from public.referrals where referred_id = '00000000-0000-0000-0000-000000000053'), '00000000-0000-0000-0000-00000000000a'::uuid);

-- Leaving and rejoining doesn't credit anyone twice.
delete from public.memberships where person_id = '00000000-0000-0000-0000-000000000053';
insert into public.memberships (person_id) values ('00000000-0000-0000-0000-000000000053');
select t.eq('rejoin: still one referral', (select count(*) from public.referrals where referred_id = '00000000-0000-0000-0000-000000000053'), 1::bigint);
select t.eq('rejoin: one referral_joined', (select count(*) from public.member_events e join public.referrals r on r.id = e.referral_id where e.kind = 'referral_joined' and r.referred_id = '00000000-0000-0000-0000-000000000053'), 1::bigint);

-- Joining with no referral at all still records the join.
insert into public.people (id, email) values ('00000000-0000-0000-0000-000000000054', 'nobody@example.org');
insert into public.memberships (person_id) values ('00000000-0000-0000-0000-000000000054');
select t.eq('no referral: joined without one', (select referral_id from public.member_events where kind = 'joined' and person_id = '00000000-0000-0000-0000-000000000054'), null::uuid);

-- A link to a referral already completed by someone else falls back to email matching.
insert into public.referrals (id, referrer_id, referred_email) values ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', 'kim@example.org');
select public.submit_intake('20000000-0000-0000-0000-000000000004', 'Kim', 'L', 'kim@example.org', 'sdc-members', :answers, (select referral_id from r1));
insert into public.people (id, email) values ('00000000-0000-0000-0000-000000000055', 'kim@example.org');
insert into public.memberships (person_id) values ('00000000-0000-0000-0000-000000000055');
select t.eq('used link already completed: falls back to email', (select referrer_id from public.referrals where referred_id = '00000000-0000-0000-0000-000000000055'), '00000000-0000-0000-0000-00000000000b'::uuid);

-- ---------- invites ----------
do $$ begin
  update public.referrals set invite_sent_at = now() where invite_requested_at is null and referred_email = 'priya@example.org';
  raise exception 'FAIL sent without a request';
exception when check_violation then raise notice 'ok  can''t mark sent without a request';
end $$;

-- ---------- sending invites (20261201000050_referral_invites) ----------
select public.mark_referral_invite_sent(referral_id) from public.claim_referral_invites(1000);
set role anon;
select t.eq('invite asked for', (select status from public.refer_friend(:amara, 'Zed Young', 'zed@example.org', true)), 'emailed');
select t.eq('second invite asked for', (select status from public.refer_friend(:amara, 'Yan', 'yan@example.org', true)), 'emailed');
select t.eq('third invite asked for', (select status from public.refer_friend(:amara, 'Uma', 'uma@example.org', true)), 'emailed');
select t.eq('fourth invite asked for', (select status from public.refer_friend(:amara, 'Sol', 'sol@example.org', true)), 'emailed');
select t.eq('old invite asked for', (select status from public.refer_friend(:amara, 'Old', 'old@example.org', true)), 'emailed');
do $$ begin
  perform public.claim_referral_invites();
  raise exception 'FAIL anon claimed invites';
exception when insufficient_privilege then raise notice 'ok  anon can''t claim invites';
end $$;
do $$ begin
  perform public.withdraw_referral_invites();
  raise exception 'FAIL anon withdrew invites';
exception when insufficient_privilege then raise notice 'ok  anon can''t withdraw invites';
end $$;
reset role;
-- Before the email goes: Yan joins, Uma unsubscribes, Sol is suppressed; Old's has waited too long.
insert into public.people (id, email) values ('00000000-0000-0000-0000-000000000061', 'yan@example.org'), ('00000000-0000-0000-0000-000000000063', 'uma@example.org');
insert into public.memberships (person_id) values ('00000000-0000-0000-0000-000000000061');
update public.people set unsubscribed_at = now(), unsubscribe_reason = 'self' where email = 'uma@example.org';
insert into public.suppressed_emails (email_hash, reason) values (public.email_hash('sol@example.org'), 'unsubscribed');
update public.referrals set invite_requested_at = now() - interval '4 days' where referred_email = 'old@example.org';

select t.eq('claims the one that can go, naming the referrer', (select string_agg(friend_email || '|' || referrer_first_name || '|' || referrer_name, ',') from public.claim_referral_invites()), 'zed@example.org|Amara|Amara Okafor');
select t.eq('claimed, not yet sent', (select invite_claimed_at is not null and invite_sent_at is null from public.referrals where referred_email = 'zed@example.org'), true);
select t.eq('joined, unsubscribed, suppressed or waited three days: withdrawn', (select count(*) from public.referrals where referred_email in ('yan@example.org', 'uma@example.org', 'sol@example.org', 'old@example.org') and invite_requested_at is not null), 0::bigint);
select t.eq('not claimed again while it is being sent', (select count(*) from public.claim_referral_invites()), 0::bigint);

-- Being sent as its three days run out: left alone until it's sent or the claim goes stale.
update public.referrals set invite_requested_at = now() - interval '4 days' where referred_email = 'zed@example.org';
select public.withdraw_referral_invites();
select t.eq('an invite being sent is not withdrawn', (select invite_requested_at is not null from public.referrals where referred_email = 'zed@example.org'), true);
select public.mark_referral_invite_sent(id) from public.referrals where referred_email = 'zed@example.org';
select t.eq('sent is recorded', (select invite_sent_at is not null from public.referrals where referred_email = 'zed@example.org'), true);
set role anon;
select t.eq('so nobody else can invite them', (select status from public.refer_friend(:bea, 'Zed', 'zed@example.org', true)), 'emailed');
reset role;
select t.eq('one email per address', (select count(*) from public.referrals where referred_email = 'zed@example.org' and invite_requested_at is not null), 1::bigint);

-- An expired request nobody has withdrawn yet doesn't swallow the next member's.
insert into public.referrals (referrer_id, referred_email, invite_requested_at) values ('00000000-0000-0000-0000-00000000000a', 'ivy@example.org', now() - interval '4 days');
set role anon;
select t.eq('referring past an expired request', (select status from public.refer_friend(:bea, 'Ivy', 'ivy@example.org', true)), 'emailed');
reset role;
select t.eq('the new request stands, the old one is withdrawn', (select string_agg(p.first_name, ',') from public.referrals r join public.people p on p.id = r.referrer_id where r.referred_email = 'ivy@example.org' and r.invite_requested_at is not null), 'Bea');

-- A send that failed, or whose run died, goes again after 15 minutes, behind one not tried yet.
select t.eq('first try', (select string_agg(friend_email, ',') from public.claim_referral_invites()), 'ivy@example.org');
update public.referrals set invite_claimed_at = now() - interval '16 minutes' where referred_email = 'ivy@example.org';
set role anon;
select t.eq('another invite asked for', (select status from public.refer_friend(:bea, 'Wes', 'wes@example.org', true)), 'emailed');
reset role;
select t.eq('untried first', (select string_agg(friend_email, ',') from public.claim_referral_invites(1)), 'wes@example.org');
select t.eq('then the stale claim', (select string_agg(friend_email, ',') from public.claim_referral_invites(1)), 'ivy@example.org');
select public.mark_referral_invite_sent(id) from public.referrals where referred_email in ('wes@example.org', 'ivy@example.org') and invite_claimed_at is not null;
update public.referrals set invite_claimed_at = now() - interval '1 hour' where invite_claimed_at is not null;
select t.eq('sent is never claimed again', (select count(*) from public.claim_referral_invites()), 0::bigint);

-- The referrer's name: kept when it's a name, left out when it could read as a link or hides characters.
create function t.named(p_first text, p_last text, p_friend text) returns text language plpgsql as $$
declare v text;
begin
  update public.people set first_name = p_first, last_name = p_last where id = '00000000-0000-0000-0000-00000000000d';
  perform public.refer_friend('10000000-0000-0000-0000-00000000000d', 'Vic', p_friend, true);
  select referrer_first_name || '|' || referrer_name into v from public.claim_referral_invites() where friend_email = p_friend;
  return v;
end $$;
select t.eq('a title with a full stop is a name', t.named('Dr.', 'Patel', 'n1@example.org'), 'Dr.|Dr. Patel');
select t.eq('hyphens and apostrophes are a name', t.named('Mary-Jane', 'O''Neil', 'n2@example.org'), 'Mary-Jane|Mary-Jane O''Neil');
select t.eq('a web address is not', t.named('Prizes at', 'www.evil.example', 'n3@example.org'), '|');
select t.eq('nor an email address', t.named('a@b', null, 'n4@example.org'), '|');
select t.eq('nor a hidden right-to-left override', t.named(U&'Lee\202E', 'Ng', 'n5@example.org'), '|');
update public.people set first_name = 'Lee', last_name = null where id = '00000000-0000-0000-0000-00000000000d';
select public.mark_referral_invite_sent(id) from public.referrals where referred_email like 'n_@example.org';

-- The friend's own unsubscribe link.
set role anon;
select t.eq('invite asked for a friend who will unsubscribe', (select status from public.refer_friend(:amara, 'Tom', 'tom@example.org', true)), 'emailed');
reset role;
select invite_token as tom from public.referrals where referred_email = 'tom@example.org' \gset
set role anon;
select t.eq('invite token unsubscribes', public.unsubscribe_by_token(:'tom'), '');
select t.eq('unknown token still unknown', public.unsubscribe_by_token(gen_random_uuid()), null::text);
select t.eq('member token still unsubscribes the member', public.unsubscribe_by_token('10000000-0000-0000-0000-00000000000d'), 'Lee');
select t.eq('and resubscribes them', public.resubscribe_by_token('10000000-0000-0000-0000-00000000000d'), 'Lee');
reset role;
select t.eq('friend is suppressed', (select reason from public.suppressed_emails where email_hash = public.email_hash('tom@example.org')), 'unsubscribed');
select t.eq('so the invite never goes', (select count(*) from public.claim_referral_invites()), 0::bigint);
select t.eq('and its request is withdrawn', (select count(*) from public.referrals where referred_email = 'tom@example.org' and invite_requested_at is not null), 0::bigint);
set role anon;
select t.eq('invite token resubscribes', public.resubscribe_by_token(:'tom'), '');
reset role;
select t.eq('friend is no longer suppressed', (select count(*) from public.suppressed_emails where email_hash = public.email_hash('tom@example.org')), 0::bigint);

-- Unsubscribed from the invite, joined anyway (so they start unsubscribed), then resubscribed from the invite.
set role anon;
select public.unsubscribe_by_token(:'tom');
reset role;
insert into public.people (id, email) values ('00000000-0000-0000-0000-000000000062', 'tom@example.org');
select public.apply_suppression('00000000-0000-0000-0000-000000000062');
select t.eq('joined while suppressed: unsubscribed', (select unsubscribe_reason from public.people where email = 'tom@example.org'), 'imported');
set role anon;
select public.resubscribe_by_token(:'tom');
reset role;
select t.eq('resubscribing from the invite reaches the person', (select unsubscribed_at from public.people where email = 'tom@example.org'), null::timestamptz);
select t.eq('and clears the list', (select count(*) from public.suppressed_emails where email_hash = public.email_hash('tom@example.org')), 0::bigint);
set role anon;
select public.unsubscribe_by_token(:'tom');
reset role;
select t.eq('unsubscribing once joined: the person, not the list', (select (select unsubscribe_reason from public.people where email = 'tom@example.org') || '|' || (select count(*) from public.suppressed_emails where email_hash = public.email_hash('tom@example.org'))), 'self|0');

-- An address deleted at its owner's request stays off the list of people we email.
delete from public.people where email = 'tom@example.org';
insert into public.suppressed_emails (email_hash, reason) values (public.email_hash('tom@example.org'), 'deleted');
set role anon;
select t.eq('a deleted address can''t be resubscribed from an invite', public.resubscribe_by_token(:'tom'), null::text);
reset role;
select t.eq('and stays suppressed', (select reason from public.suppressed_emails where email_hash = public.email_hash('tom@example.org')), 'deleted');

-- ---------- link copied, then Send invite (20261202000400_refer_invite_after_link) ----------
insert into public.people (id, email, first_name, unsubscribe_token) values
  ('00000000-0000-0000-0000-000000000070', 'cora@example.org', 'Cora', '10000000-0000-0000-0000-000000000070');
insert into public.memberships (person_id, joined_at, join_emails) values ('00000000-0000-0000-0000-000000000070', now() - interval '1 year', false);
\set cora '''10000000-0000-0000-0000-000000000070'''
-- Invites requested for an address (by anyone), and by Cora.
create function t.invites(p_email text) returns bigint language sql security definer as $$
  select count(invite_requested_at) from public.referrals where referred_email = p_email $$;
create function t.coras(p_email text) returns bigint language sql security definer as $$
  select count(invite_requested_at) from public.referrals
  where referred_email = p_email and referrer_id = '00000000-0000-0000-0000-000000000070' $$;
grant execute on all functions in schema t to anon;
select t.eq('nothing waiting to be sent', (select count(*) from public.claim_referral_invites(1000)), 0::bigint);

set role anon;
create temp table c1 as select * from public.refer_friend(:cora, 'Kai Moss', 'kai@example.org', false);
select t.eq('copy: message', (select status from c1), 'message');
select t.eq('copy: no invite', t.invites('kai@example.org'), 0::bigint);
create temp table c2 as select * from public.refer_friend(:cora, 'Kai Moss', 'KAI@example.org', true);
select t.eq('copy then send: emailed', (select status from c2), 'emailed');
select t.eq('copy then send: the same referral', (select referral_id from c2), (select referral_id from c1));
select t.eq('copy then send: first name', (select friend_name from c2), 'Kai');
select t.eq('copy then send: no referred_on', (select referred_on from c2), null::timestamptz);
select t.eq('copy then send: invite requested', t.invites('kai@example.org'), 1::bigint);
create temp table c3 as select * from public.refer_friend(:cora, 'Kai Moss', 'kai@example.org', true);
select t.eq('send again: message', (select status from c3), 'message');
select t.eq('send again: the same referral, with referred_on', (select referral_id = (select referral_id from c1) and referred_on is not null from c3), true);
select t.eq('copy again: message', (select status from public.refer_friend(:cora, 'Kai Moss', 'kai@example.org', false)), 'message');
select t.eq('still one invite', t.invites('kai@example.org'), 1::bigint);
reset role;
select t.eq('handed out once', (select string_agg(friend_email || '|' || referrer_first_name, ',') from public.claim_referral_invites()), 'kai@example.org|Cora');
select public.mark_referral_invite_sent(referral_id) from c1;
update public.referrals set invite_claimed_at = now() - interval '1 hour' where referred_email = 'kai@example.org';
select t.eq('and never again', (select count(*) from public.claim_referral_invites()), 0::bigint);
set role anon;
select t.eq('send after it went: message', (select status from public.refer_friend(:cora, 'Kai Moss', 'kai@example.org', true)), 'message');

-- Send, then copy: a repeat, as before.
select t.eq('send first: emailed', (select status from public.refer_friend(:cora, 'Nia', 'nia@example.org', true)), 'emailed');
select t.eq('send then copy: message', (select status from public.refer_friend(:cora, 'Nia', 'nia@example.org', false)), 'message');
select t.eq('send twice: message', (select status from public.refer_friend(:cora, 'Nia', 'nia@example.org', true)), 'message');
select t.eq('send then copy: one invite', t.invites('nia@example.org'), 1::bigint);

-- A friend who can't be emailed: the first Send and every repeat answer as they would for anyone.
select t.eq('send to a bounced address: emailed', (select status from public.refer_friend(:bea, 'Bo', 'bounce@example.org', true)), 'emailed');
select t.eq('send to it again: message', (select status from public.refer_friend(:bea, 'Bo', 'bounce@example.org', true)), 'message');
select t.eq('and nothing to send', t.invites('bounce@example.org'), 0::bigint);

-- Another member's invite is waiting (pat) or has gone (zed): the same answer, and no second email.
select t.eq('another member invites pat', (select status from public.refer_friend(:bea, 'Pat', 'pat@example.org', true)), 'emailed');
select t.eq('copy pat', (select status from public.refer_friend(:cora, 'Pat', 'pat@example.org', false)), 'message');
select t.eq('copy then send, invite waiting from another member: emailed', (select status from public.refer_friend(:cora, 'Pat', 'pat@example.org', true)), 'emailed');
select t.eq('but only the first member''s invite', t.invites('pat@example.org') || '|' || t.coras('pat@example.org'), '1|0');
select t.eq('copy zed', (select status from public.refer_friend(:cora, 'Zed', 'zed@example.org', false)), 'message');
select t.eq('copy then send, already emailed by another member: emailed', (select status from public.refer_friend(:cora, 'Zed', 'zed@example.org', true)), 'emailed');
select t.eq('and nothing new requested', t.invites('zed@example.org') || '|' || t.coras('zed@example.org'), '1|0');

-- A friend who can't be emailed: the same answer, nothing requested, and asking again is a repeat
-- (so asking twice doesn't show who can't be emailed).
select t.eq('copy: member, unsubscribed, bounced, suppressed', (select count(*) from unnest(array['lee', 'unsub', 'bounce', 'gone']) e, public.refer_friend(:cora, 'Friend', e || '@example.org', false) r where r.status = 'message'), 4::bigint);
select t.eq('copy then send, a member: emailed', (select status from public.refer_friend(:cora, 'Friend', 'lee@example.org', true)), 'emailed');
select t.eq('copy then send, unsubscribed: emailed', (select status from public.refer_friend(:cora, 'Friend', 'unsub@example.org', true)), 'emailed');
select t.eq('copy then send, bounced: emailed', (select status from public.refer_friend(:cora, 'Friend', 'bounce@example.org', true)), 'emailed');
select t.eq('copy then send, suppressed: emailed', (select status from public.refer_friend(:cora, 'Friend', 'gone@example.org', true)), 'emailed');
select t.eq('none of them requested', t.invites('lee@example.org') + t.invites('unsub@example.org') + t.invites('bounce@example.org') + t.invites('gone@example.org'), 0::bigint);
select t.eq('send again to one who can''t be emailed: message, like one who can', (select status from public.refer_friend(:cora, 'Friend', 'lee@example.org', true)), 'message');
select t.eq('still none requested', t.invites('lee@example.org'), 0::bigint);

-- Not a new referral, so it works at the daily limit. Cora has made eight.
select t.eq('ninth and tenth, links copied', (select count(*) from generate_series(9, 10) i, public.refer_friend(:cora, 'Q' || i, 'q' || i || '@example.org', false) r where r.status = 'message'), 2::bigint);
select t.eq('eleventh refused', (select status from public.refer_friend(:cora, 'Q11', 'q11@example.org', true)), 'limit');
select t.eq('copy then send at the limit: emailed', (select status from public.refer_friend(:cora, 'Q10', 'q10@example.org', true)), 'emailed');
select t.eq('and requested', t.invites('q10@example.org'), 1::bigint);
select t.eq('own address, as before', (select status from public.refer_friend(:cora, 'Me', 'cora@example.org', true)), 'own_email');
select t.eq('bad address, as before', (select status from public.refer_friend(:cora, 'Q9', 'q9@example', true)), 'invalid_email');
select t.eq('bad name, as before', (select status from public.refer_friend(:cora, 'q9@example.org', 'q9@example.org', true)), 'invalid_name');
reset role;

-- A request withdrawn after three days: this member's second ask is a repeat; another member can ask.
update public.referrals set invite_requested_at = now() - interval '4 days' where referred_email = 'q10@example.org';
select public.withdraw_referral_invites();
set role anon;
select t.eq('withdrawn', t.invites('q10@example.org'), 0::bigint);
select t.eq('asking again after a withdrawal: message', (select status from public.refer_friend(:cora, 'Q10', 'q10@example.org', true)), 'message');
select t.eq('and not requested again', t.invites('q10@example.org'), 0::bigint);
select t.eq('another member can ask', (select status from public.refer_friend(:bea, 'Q10', 'q10@example.org', true)), 'emailed');
select t.eq('and theirs is requested', t.invites('q10@example.org') || '|' || t.coras('q10@example.org'), '1|0');
reset role;
select public.mark_referral_invite_sent(referral_id) from public.claim_referral_invites(1000);

-- ---------- names as typed (20261123000100_referral_names) ----------
set role anon;
select t.eq('title dropped', (select friend_name from public.refer_friend('10000000-0000-0000-0000-00000000000d', 'Dr. Priya Patel', 'drpriya@example.org', false)), 'Priya');
select t.eq('title with no full stop, any case', (select friend_name from public.refer_friend('10000000-0000-0000-0000-00000000000d', 'mrs Ana Silva', 'ana@example.org', false)), 'Ana');
select t.eq('two titles', (select friend_name from public.refer_friend('10000000-0000-0000-0000-00000000000d', 'Prof. Dr. Omar Haddad', 'omar@example.org', false)), 'Omar');
select t.eq('title and one name kept whole', (select friend_name from public.refer_friend('10000000-0000-0000-0000-00000000000d', 'Dr. Patel', 'patel@example.org', false)), 'Dr. Patel');
select t.eq('a name that only starts like a title', (select friend_name from public.refer_friend('10000000-0000-0000-0000-00000000000d', 'Drew Barry', 'drew@example.org', false)), 'Drew');
select t.eq('no title: first word', (select friend_name from public.refer_friend('10000000-0000-0000-0000-00000000000d', 'Mei Lin Chen', 'mei@example.org', false)), 'Mei');
reset role;
select t.eq('title dropped: stored first and last', (select referred_first_name || '|' || referred_last_name from public.referrals where referred_email = 'drpriya@example.org'), 'Priya|Patel');
select t.eq('two titles: stored', (select referred_first_name || '|' || referred_last_name from public.referrals where referred_email = 'omar@example.org'), 'Omar|Haddad');

\echo ALL REFERRAL TESTS PASSED
