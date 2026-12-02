-- Tests for submit_intake's limits (20261202000200_join_intake_hardening.sql). Each check raises if it fails.

create schema t;
create function t.ok(p_name text, p_ok boolean) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAIL %', p_name; end if;
  raise notice 'ok  %', p_name;
end;
$$;
-- True when the call is refused as invalid input (22023).
create function t.invalid(p_sql text) returns boolean language plpgsql as $$
begin
  execute p_sql;
  return false;
exception when others then
  return sqlstate = '22023';
end;
$$;
create function t.id(p_n int) returns uuid language sql as $$ select ('20000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid $$;
create function t.rows(p_email text) returns bigint language sql security definer as $$ select count(*) from public.intake_submissions where email = p_email $$;
-- The most the form can send: nine ranked topics and five ways at the longest label the function allows,
-- and every typed answer at its field's limit, in characters that take the most room once escaped.
create function t.largest() returns jsonb language sql as $$
  select jsonb_build_object(
    'submittedAt', '2026-12-02T15:00:00.000Z',
    'topics', (select jsonb_agg(jsonb_build_object('rank', n, 'topic', repeat('t', 120))) from generate_series(1, 9) n),
    'topicsOther', repeat(E'\x01', 120),
    'ways', (select jsonb_agg(repeat('w', 120)) from generate_series(1, 5)),
    'waysOther', repeat(E'\x01', 80),
    'location', repeat('l', 120),
    'timeAvailable', repeat('a', 120),
    'hopes', repeat(E'\x01', 600))
$$;
-- Answers that are exactly p_bytes long as JSON text.
create function t.sized(p_bytes int) returns jsonb language sql as $$
  select jsonb_build_object('topics', '[]'::jsonb, 'hopes', repeat('h', p_bytes - octet_length('{"hopes": "", "topics": []}')))
$$;
grant usage on schema t to public;
grant execute on all functions in schema t to public;

insert into public.people (id, email, first_name) values ('10000000-0000-0000-0000-0000000000a1', 'referrer@example.org', 'Rae');
insert into public.memberships (person_id) values ('10000000-0000-0000-0000-0000000000a1');
insert into public.referrals (id, referrer_id, referred_email) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-0000000000a1', 'fay@example.org');

\set answers '''{"topics": [], "hopes": "Meet people"}'''

set role anon;

-- ---------- valid input: as before ----------
select public.submit_intake(t.id(1), ' Fay ', ' Friend ', ' Fay@Example.org ', 'sdc-members', :answers, '30000000-0000-0000-0000-000000000001');
select public.submit_intake(t.id(2), repeat('n', 100), repeat('m', 100), repeat('a', 242) || '@example.org', 'ride-for-refuage', t.largest());
reset role;
select t.ok('stored trimmed and lowercased, with the referral', (select first_name = 'Fay' and last_name = 'Friend' and email = 'fay@example.org'
  and form_source = 'sdc-members' and answers = :answers::jsonb and referral_id = '30000000-0000-0000-0000-000000000001'
  from public.intake_submissions where submission_id = t.id(1)));
select t.ok('copied into the survey', (select count(*) = 1 from public.survey_responses where intake_submission_id = t.id(1)));
select t.ok('names of 100, an email of 254 and the form''s largest answers are stored',
  (select char_length(first_name) = 100 and char_length(email) = 254 and answers = t.largest()
   from public.intake_submissions where submission_id = t.id(2)));
select t.ok('the largest answers are under half the limit', octet_length(t.largest()::text) between 6000 and 8000);

set role anon;
select public.submit_intake(t.id(1), 'Faye', 'Friend', 'faye@example.org', 'sdc-members', '{"topics": []}');
reset role;
select t.ok('same id: overwritten, referral kept', (select first_name = 'Faye' and email = 'faye@example.org' and answers = '{"topics": []}'
  and referral_id = '30000000-0000-0000-0000-000000000001' and updated_at >= created_at
  from public.intake_submissions where submission_id = t.id(1)) and (select count(*) = 2 from public.intake_submissions));

-- ---------- too long, or not one plain address: refused, nothing stored ----------
set role anon;
select t.ok('first name of 101', t.invalid(format($$select public.submit_intake(t.id(10), %L, 'B', 'long@example.org', 'sdc-members', '{"topics": []}')$$, repeat('n', 101))));
select t.ok('last name of 200,000', t.invalid(format($$select public.submit_intake(t.id(11), 'A', %L, 'long@example.org', 'sdc-members', '{"topics": []}')$$, repeat('n', 200000))));
select t.ok('email of 255', t.invalid(format($$select public.submit_intake(t.id(12), 'A', 'B', %L, 'sdc-members', '{"topics": []}')$$, repeat('a', 243) || '@example.org')));
select t.ok('two addresses', t.invalid($$select public.submit_intake(t.id(13), 'A', 'B', 'a@example.org,b@example.org', 'sdc-members', '{"topics": []}')$$));
select t.ok('address in brackets', t.invalid($$select public.submit_intake(t.id(14), 'A', 'B', '<a@example.org>', 'sdc-members', '{"topics": []}')$$));
select public.submit_intake(t.id(18), 'A', 'B', 'ida@bücher.example', 'sdc-members', '{"topics": []}');
select t.ok('a non-ASCII domain is still accepted', t.rows('ida@bücher.example') = 1);
select t.ok('no address', t.invalid($$select public.submit_intake(t.id(15), 'A', 'B', 'nobody', 'sdc-members', '{"topics": []}')$$));
select t.ok('answers of 16,001 bytes', t.invalid(format($$select public.submit_intake(t.id(16), 'A', 'B', 'long@example.org', 'sdc-members', %L)$$,
  t.sized(16001)::text)));
select t.ok('answers of 8 MB', t.invalid(format($$select public.submit_intake(t.id(17), 'A', 'B', 'long@example.org', 'sdc-members', %L)$$,
  jsonb_build_object('topics', '[]'::jsonb, 'hopes', repeat('h', 8000000))::text)));
select public.submit_intake(t.id(18), 'A', 'B', 'long@example.org', 'sdc-members', t.sized(16000));
-- An overwrite is checked too, and a refused one leaves the stored row alone.
select t.ok('overwrite with a long name', t.invalid(format($$select public.submit_intake(t.id(1), %L, 'B', 'faye@example.org', 'sdc-members', '{"topics": []}')$$, repeat('n', 101))));
reset role;
select t.ok('answers of exactly 16,000 bytes are stored', (select octet_length(answers::text) = 16000 from public.intake_submissions where submission_id = t.id(18)));
select t.ok('nothing refused was stored', (select count(*) = 3 from public.intake_submissions)
  and (select first_name = 'Faye' from public.intake_submissions where submission_id = t.id(1))
  and (select count(*) = 3 from public.survey_responses where intake_submission_id is not null));

-- ---------- ten new submissions an hour per address ----------
set role anon;
select public.submit_intake(t.id(100 + n), 'Lim', 'It', 'limit@example.org', 'sdc-members', :answers) from generate_series(1, 10) n;
select t.ok('ten stored', t.rows('limit@example.org') = 10);
select public.submit_intake(t.id(100 + n), 'Lim', 'It', ' LIMIT@Example.org ', 'sdc-members', :answers) from generate_series(11, 60) n;
select t.ok('the next fifty are not stored, and the call does not fail', t.rows('limit@example.org') = 10);
select public.submit_intake(t.id(101), 'Limm', 'It', 'limit@example.org', 'sdc-members', '{"topics": []}');
select public.submit_intake(t.id(200), 'Other', 'Person', 'other@example.org', 'sdc-members', :answers);
reset role;
select t.ok('a stored submission can still be saved again', (select first_name = 'Limm' and answers = '{"topics": []}'
  from public.intake_submissions where submission_id = t.id(101)));
select t.ok('another address is not held up', t.rows('other@example.org') = 1);
select t.ok('nothing copied into the survey for the ones not stored',
  (select count(*) = 10 from public.survey_responses where email = 'limit@example.org'));

update public.intake_submissions set created_at = now() - interval '61 minutes' where submission_id = t.id(101);
set role authenticated;
select public.submit_intake(t.id(161), 'Lim', 'It', 'limit@example.org', 'sdc-members', :answers);
select public.submit_intake(t.id(162), 'Lim', 'It', 'limit@example.org', 'sdc-members', :answers);
reset role;
select t.ok('an hour on, there is room for one more', t.rows('limit@example.org') = 11
  and exists (select 1 from public.intake_submissions where submission_id = t.id(161))
  and not exists (select 1 from public.intake_submissions where submission_id = t.id(162)));

-- A retry can't be used to move a stored submission onto an address that is over its limit.
set role anon;
select public.submit_intake(t.id(170), 'Else', 'Where', 'elsewhere@example.org', 'sdc-members', :answers);
select public.submit_intake(t.id(170), 'Lim', 'It', 'limit@example.org', 'sdc-members', :answers);
reset role;
select t.ok('a saved submission can''t switch to an address at its limit', t.rows('limit@example.org') = 11 and t.rows('elsewhere@example.org') = 1);

-- ---------- the table is still closed ----------
set role anon;
select t.ok('anon: cannot read submissions', (select count(*) = 0 from public.intake_submissions));
reset role;

select 'ALL INTAKE LIMIT TESTS PASSED';
