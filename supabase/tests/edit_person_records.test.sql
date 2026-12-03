-- Tests for 20261203000400_update_person.sql: what is filed under an address (intake answers with their survey
-- response, join requests, page visits) moves with the person when their email changes and back on Undo, so
-- delete_people, which clears by current address, removes exactly the deleted person's records and never anyone
-- else's. Each check raises if it fails.

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a1', 'admin@example.org');
insert into public.people (id, email, first_name, last_name, user_id) values
  ('10000000-0000-0000-0000-0000000000a1', 'admin@example.org', 'Ada', 'Admin', '00000000-0000-0000-0000-0000000000a1');
insert into public.admins (person_id) values ('10000000-0000-0000-0000-0000000000a1');

create schema t;
grant usage on schema t to public;
create function t.ok(p_name text, p_ok boolean) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAIL %', p_name; end if;
  raise notice 'ok  %', p_name;
end;
$$;
create function t.eq(p_name text, p_got text, p_want text) returns void language plpgsql as $$
begin
  if p_got is distinct from p_want then raise exception 'FAIL %: got %, want %', p_name, p_got, p_want; end if;
  raise notice 'ok  %', p_name;
end;
$$;
create function t.ada() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
  perform set_config('request.jwt.claims',
    jsonb_build_object('amr', jsonb_build_array(jsonb_build_object('method', 'otp', 'timestamp', extract(epoch from now())::bigint)))::text, false);
  set role authenticated;
end;
$$;
create function t.pid(n int) returns uuid language sql as $$ select ('20000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
create function t.sid(n int) returns uuid language sql as $$ select ('55000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
-- Person n, a member.
create function t.mk(n int, e text) returns void language sql security definer as $$
  insert into public.people (id, email, first_name, last_name) values (t.pid(n), e, 'P' || n, 'L');
  insert into public.memberships (person_id, join_emails) values (t.pid(n), false) $$;
-- Intake answers n filed under an address, with the page visit that goes with them.
create function t.intake(n int, e text) returns void language sql security definer as $$
  insert into public.intake_submissions (submission_id, first_name, last_name, email, form_source, answers)
  values (t.sid(n), 'F', 'L', e, 'sdc-members', '{"hopes": "x"}');
  insert into public.page_visits (person_id, key_id, page_key, total_ms, active_ms, left_via) values (t.sid(n), e, 'welcome', 10, 5, 'next') $$;
-- Where intake answers n are now: 'gone', or the address they are filed under and who their survey response is linked to.
create function t.at(n int) returns text language sql security definer as $$
  select case
    when (select count(*) from public.intake_submissions where submission_id = t.sid(n)) = 0
      and (select count(*) from public.survey_responses where intake_submission_id = t.sid(n)) = 0
      and (select count(*) from public.page_visits where person_id = t.sid(n)) = 0 then 'gone'
    else coalesce((select email from public.intake_submissions where submission_id = t.sid(n)), '(no intake)')
      || ' visit ' || coalesce((select key_id from public.page_visits where person_id = t.sid(n)), '(none)')
      || ' response ' || coalesce((select email from public.survey_responses where intake_submission_id = t.sid(n)), '(none)')
      || ' of ' || coalesce((select (substr(person_id::text, 25)::int)::text from public.survey_responses where intake_submission_id = t.sid(n)), 'nobody')
  end $$;
create function t.there(n int, e text, who text) returns text language sql as $$ select e || ' visit ' || e || ' response ' || e || ' of ' || who $$;
create function t.ed(n int, was text, new text) returns text language sql as $$
  select public.update_person(t.pid(n), 'P' || n, 'L', new, 'P' || n, 'L', was) $$;
create function t.undo(n int, cur text) returns text language sql as $$
  select public.undo_person_update(t.pid(n), 'P' || n, 'L', cur) $$;
create function t.del(variadic n int[]) returns int language sql as $$
  select public.delete_people((select array_agg(t.pid(x)) from unnest(n) x)) $$;
grant execute on all functions in schema t to public;

-- delete_people is the function production has: this migration doesn't recreate it.
select t.ok('delete_people is defined once, as before', (select count(*) = 1 and bool_and(prosrc like '%delete from public.intake_submissions where lower(btrim(email)) = any (emails);%')
  from pg_proc where proname = 'delete_people'));

-- ---------- the records move with the edit, and back with Undo ----------
select t.mk(60, 'x0@e.org'); select t.intake(60, 'x0@e.org');
insert into public.subscriptions (id, paypal_subscription_id, paypal_plan_id, status) values ('20000000-0000-0000-0000-0000000000f1', 'I-X0', 'P-1', 'cancelled');
insert into public.join_requests (subscription_id, first_name, last_name, email) values ('20000000-0000-0000-0000-0000000000f1', 'P60', 'L', 'x0@e.org');
select t.eq('setup: filed under x and linked to them', t.at(60), t.there(60, 'x0@e.org', '60'));
select t.ada();
select t.eq('x to y', t.ed(60, 'x0@e.org', 'y0@e.org'), 'updated');
reset role;
select t.eq('intake answers, page visit and survey response are under y, still theirs', t.at(60), t.there(60, 'y0@e.org', '60'));
select t.ok('the join request too', (select email = 'y0@e.org' from public.join_requests where subscription_id = '20000000-0000-0000-0000-0000000000f1'));
select t.ok('the edit recorded what it moved', (select moved = jsonb_build_object('intake', jsonb_build_array(t.sid(60)), 'joins', jsonb_build_array('20000000-0000-0000-0000-0000000000f1'),
  'visits', (select jsonb_agg(id) from public.page_visits where person_id = t.sid(60))) from public.person_edits where person_id = t.pid(60) and kind = 'email'));
select t.ok('the survey answers are intact', (select count(*) > 0 from public.survey_answers a join public.survey_responses r on r.id = a.response_id where r.intake_submission_id = t.sid(60)));
select t.intake(61, 'x0@e.org');
select t.ada();
select t.eq('undo', t.undo(60, 'y0@e.org'), 'undone');
reset role;
select t.eq('everything it moved is back under x', t.at(60), t.there(60, 'x0@e.org', '60'));
select t.ok('with the join request', (select email = 'x0@e.org' from public.join_requests where subscription_id = '20000000-0000-0000-0000-0000000000f1'));
select t.eq('a stranger''s answers filed under x meanwhile are theirs again (the address is)', t.at(61), t.there(61, 'x0@e.org', '60'));

-- ---------- 1. the address is reused by a new person, who is deleted ----------
select t.mk(1, 'x1@e.org'); select t.intake(1, 'x1@e.org');
select t.ada(); select t.eq('1. Otto leaves x', t.ed(1, 'x1@e.org', 'otto1@e.org'), 'updated'); reset role;
select t.mk(2, 'x1@e.org');
select t.ada(); select t.ok('1. Sue, new with x, is deleted', t.del(2) = 1); reset role;
select t.eq('1. Otto''s records are untouched', t.at(1), t.there(1, 'otto1@e.org', '1'));

-- ---------- 2. the same, and Sue's email was edited before she is deleted ----------
select t.mk(3, 'x2@e.org'); select t.intake(3, 'x2@e.org');
select t.ada(); select t.eq('2. Otto leaves x', t.ed(3, 'x2@e.org', 'otto2@e.org'), 'updated'); reset role;
select t.mk(4, 'x2@e.org');
select t.ada(); select t.eq('2. Sue moves', t.ed(4, 'x2@e.org', 'y2@e.org'), 'updated'); select t.ok('2. and is deleted', t.del(4) = 1); reset role;
select t.eq('2. Otto''s records are untouched', t.at(3), t.there(3, 'otto2@e.org', '3'));

-- ---------- 3. Sue takes, by an edit, the address Otto left ----------
select t.mk(5, 'x3@e.org'); select t.intake(5, 'x3@e.org'); select t.mk(6, 's3@e.org'); select t.intake(6, 's3@e.org');
select t.ada(); select t.eq('3. Otto leaves x', t.ed(5, 'x3@e.org', 'otto3@e.org'), 'updated'); select t.eq('3. Sue takes x', t.ed(6, 's3@e.org', 'x3@e.org'), 'updated'); reset role;
select t.intake(7, 'x3@e.org');
select t.ada(); select t.ok('3. Sue is deleted', t.del(6) = 1); reset role;
select t.eq('3. Otto''s stay', t.at(5), t.there(5, 'otto3@e.org', '5'));
select t.eq('3. Sue''s from her first address go', t.at(6), 'gone');
select t.eq('3. and what she filed under x', t.at(7), 'gone');

-- ---------- 4. answers filed under y before the person is moved onto y ----------
select t.mk(8, 's4@e.org'); select t.intake(8, 'y4@e.org');
select t.eq('4. setup: nobody''s yet', t.at(8), t.there(8, 'y4@e.org', 'nobody'));
select t.ada(); select t.eq('4. moved onto y: can''t be undone', t.ed(8, 's4@e.org', 'y4@e.org'), 'updated_final'); select t.eq('4. undo', t.undo(8, 'y4@e.org'), 'changed'); reset role;
select t.eq('4. an address''s records belong to whoever holds it', t.at(8), t.there(8, 'y4@e.org', '8'));
select t.ada(); select t.ok('4. deleted', t.del(8) = 1); reset role;
select t.eq('4. no intake row is left with their name and address', t.at(8), 'gone');
-- Never edited, and the answers came before the person: as it always was.
select t.intake(9, 'c4@e.org'); select t.mk(9, 'c4@e.org');
select t.ada(); select t.ok('4b. deleted', t.del(9) = 1); reset role;
select t.eq('4b. their answers go', t.at(9), 'gone');

-- ---------- 5. answers filed under y after the edit: Undo is refused, so they stay the person's ----------
select t.mk(10, 'x5@e.org');
select t.ada(); select t.eq('5. x to y', t.ed(10, 'x5@e.org', 'y5@e.org'), 'updated'); reset role;
select t.intake(10, 'y5@e.org');
select t.ada(); select t.eq('5. undo is refused once something is filed under y', t.undo(10, 'y5@e.org'), 'changed'); reset role;
select t.ok('5. they are still on y', (select email = 'y5@e.org' from public.people where id = t.pid(10)));
select t.ada(); select t.ok('5. deleted', t.del(10) = 1); reset role;
select t.eq('5. what they filed under y goes', t.at(10), 'gone');

-- ---------- 6. x to y and back to x ----------
select t.mk(11, 'x6@e.org'); select t.intake(11, 'x6@e.org');
select t.ada(); select t.eq('6. x to y', t.ed(11, 'x6@e.org', 'y6@e.org'), 'updated'); reset role;
select t.intake(12, 'y6@e.org'); select t.intake(13, 'x6@e.org');
select t.eq('6. filed under x while they are on y: nobody''s', t.at(13), t.there(13, 'x6@e.org', 'nobody'));
select t.ada(); select t.eq('6. back to x, which has records by now', t.ed(11, 'y6@e.org', 'x6@e.org'), 'updated_final'); reset role;
select t.eq('6. both of theirs are under x', t.at(11) || ' / ' || t.at(12), t.there(11, 'x6@e.org', '11') || ' / ' || t.there(12, 'x6@e.org', '11'));
select t.eq('6. and the one filed under x in between is the holder''s', t.at(13), t.there(13, 'x6@e.org', '11'));
select t.intake(14, 'x6@e.org'); select t.intake(15, 'y6@e.org');
select t.ada(); select t.ok('6. deleted', t.del(11) = 1); reset role;
select t.eq('6. everything under their address goes', concat_ws(' / ', t.at(11), t.at(12), t.at(13), t.at(14)), 'gone / gone / gone / gone');
select t.eq('6. a stranger''s answers under y afterwards stay', t.at(15), t.there(15, 'y6@e.org', 'nobody'));

-- ---------- 7. two people swap addresses ----------
select t.mk(20, 'a7@e.org'); select t.mk(21, 'b7@e.org'); select t.intake(20, 'a7@e.org'); select t.intake(21, 'b7@e.org');
select t.ada();
select t.eq('7. A steps aside', t.ed(20, 'a7@e.org', 'tmp7@e.org'), 'updated');
select t.eq('7. B takes a', t.ed(21, 'b7@e.org', 'a7@e.org'), 'updated');
select t.eq('7. A takes b', t.ed(20, 'tmp7@e.org', 'b7@e.org'), 'updated');
reset role;
select t.intake(22, 'a7@e.org'); select t.intake(23, 'b7@e.org');
select t.ada(); select t.ok('7. A deleted', t.del(20) = 1); reset role;
select t.eq('7. A''s go', t.at(20) || ' / ' || t.at(23), 'gone / gone');
select t.eq('7. B''s stay', t.at(21) || ' / ' || t.at(22), t.there(21, 'a7@e.org', '21') || ' / ' || t.there(22, 'a7@e.org', '21'));
select t.ada(); select t.ok('7. B deleted', t.del(21) = 1); reset role;
select t.eq('7. B''s go', t.at(21) || ' / ' || t.at(22), 'gone / gone');

-- ---------- 8. two people who had the same address in turn, deleted in one call ----------
select t.mk(30, 'x8@e.org'); select t.mk(31, 'q8@e.org'); select t.intake(30, 'x8@e.org');
select t.ada(); select t.eq('8. A leaves x', t.ed(30, 'x8@e.org', 'z8@e.org'), 'updated'); reset role;
select t.intake(31, 'x8@e.org');
select t.ada(); select t.eq('8. B takes x, which has a stranger''s answers by now', t.ed(31, 'q8@e.org', 'x8@e.org'), 'updated_final'); reset role;
select t.eq('8. they are B''s: the address is', t.at(31), t.there(31, 'x8@e.org', '31'));
select t.intake(32, 'x8@e.org'); select t.intake(33, 'z8@e.org'); select t.intake(34, 'q8@e.org');
select t.ada(); select t.ok('8. both deleted', t.del(30, 31) = 2); reset role;
select t.eq('8. all of theirs go', concat_ws(' / ', t.at(30), t.at(31), t.at(32), t.at(33)), 'gone / gone / gone / gone');
select t.eq('8. a stranger''s under the address B left stay', t.at(34), t.there(34, 'q8@e.org', 'nobody'));

-- ---------- 9. everything in one transaction ----------
select t.mk(40, 'x9@e.org'); select t.mk(41, 'o9@e.org');
select t.ada();
begin;
select t.eq('9. Sue leaves x', t.ed(40, 'x9@e.org', 'y9@e.org'), 'updated');
select t.eq('9. Otto takes it', t.ed(41, 'o9@e.org', 'x9@e.org'), 'updated');
reset role;
select t.intake(41, 'x9@e.org'); select t.intake(40, 'y9@e.org');
commit;
select t.ada(); select t.ok('9. Sue deleted', t.del(40) = 1); reset role;
select t.eq('9. Otto''s, filed at the same instant, stay', t.at(41), t.there(41, 'x9@e.org', '41'));
select t.eq('9. Sue''s go', t.at(40), 'gone');

-- ---------- 10. several edits, with strangers filing under each address left behind ----------
select t.mk(50, 'a10@e.org'); select t.intake(50, 'a10@e.org');
select t.ada(); select t.eq('10. a to b', t.ed(50, 'a10@e.org', 'b10@e.org'), 'updated'); reset role;
select t.intake(51, 'b10@e.org'); select t.intake(52, 'a10@e.org');
select t.ada(); select t.eq('10. b to c', t.ed(50, 'b10@e.org', 'c10@e.org'), 'updated'); reset role;
select t.intake(53, 'c10@e.org'); select t.intake(54, 'b10@e.org');
select t.ada(); select t.eq('10. c to d', t.ed(50, 'c10@e.org', 'd10@e.org'), 'updated'); reset role;
select t.intake(55, 'd10@e.org'); select t.intake(56, 'c10@e.org');
select t.eq('10. all four of theirs are under d', concat_ws(' / ', t.at(50), t.at(51), t.at(53), t.at(55)),
  concat_ws(' / ', t.there(50, 'd10@e.org', '50'), t.there(51, 'd10@e.org', '50'), t.there(53, 'd10@e.org', '50'), t.there(55, 'd10@e.org', '50')));
select t.ada(); select t.ok('10. deleted', t.del(50) = 1); reset role;
select t.eq('10. their own go', concat_ws(' / ', t.at(50), t.at(51), t.at(53), t.at(55)), 'gone / gone / gone / gone');
select t.eq('10. the strangers'' stay', concat_ws(' / ', t.at(52), t.at(54), t.at(56)),
  concat_ws(' / ', t.there(52, 'a10@e.org', 'nobody'), t.there(54, 'b10@e.org', 'nobody'), t.there(56, 'c10@e.org', 'nobody')));
select t.ok('10. no edit rows are left', (select count(*) = 0 from public.person_edits where person_id = t.pid(50)));

select 'ALL EDIT PERSON RECORDS TESTS PASSED';
