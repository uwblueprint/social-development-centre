-- Tests for 20261129000100_link_survey_responses.sql. Each check raises if it fails.

create schema t;
create function t.ok(p_name text, p_ok boolean) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAIL %', p_name; end if;
  raise notice 'ok  %', p_name;
end;
$$;
create function t.person_of(p_submission uuid) returns uuid language sql as
  $$ select person_id from public.survey_responses where intake_submission_id = p_submission $$;

insert into public.people (id, email) values ('10000000-0000-0000-0000-0000000000a1', 'known@example.org');
select public.submit_intake('20000000-0000-0000-0000-000000000001', 'Kay', 'Known', 'known@example.org', 'sdc-members', '{"topics": []}');
select public.submit_intake('20000000-0000-0000-0000-000000000002', 'Nia', 'New', ' New@Example.org', 'sdc-members', '{"topics": []}');
select public.submit_intake('20000000-0000-0000-0000-000000000003', 'Mo', 'Moved', 'moved@example.org', 'sdc-members', '{"topics": []}');

select t.ok('already in People: linked at submit', t.person_of('20000000-0000-0000-0000-000000000001') = '10000000-0000-0000-0000-0000000000a1');
select t.ok('not in People yet: unlinked', t.person_of('20000000-0000-0000-0000-000000000002') is null);

insert into public.people (id, email) values ('10000000-0000-0000-0000-0000000000a2', 'new@example.org');
select t.ok('added to People later: linked', t.person_of('20000000-0000-0000-0000-000000000002') = '10000000-0000-0000-0000-0000000000a2');

insert into public.people (id, email) values ('10000000-0000-0000-0000-0000000000a3', 'old@example.org');
update public.people set email = 'moved@example.org' where id = '10000000-0000-0000-0000-0000000000a3';
select t.ok('email changed to the one they used: linked', t.person_of('20000000-0000-0000-0000-000000000003') = '10000000-0000-0000-0000-0000000000a3');
select t.ok('a linked response keeps its person', t.person_of('20000000-0000-0000-0000-000000000001') = '10000000-0000-0000-0000-0000000000a1');

select 'ALL SURVEY LINK TESTS PASSED';
