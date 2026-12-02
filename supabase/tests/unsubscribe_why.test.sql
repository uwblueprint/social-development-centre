-- Tests for 20261202002300_unsubscribe_why.sql. Each check raises if it fails.

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a1', 'admin@example.org');
insert into public.people (id, email, first_name, user_id, unsubscribe_token) values
  ('10000000-0000-0000-0000-0000000000a1', 'admin@example.org', 'Ada', '00000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-0000000000a1'),
  ('10000000-0000-0000-0000-000000000001', 'una@example.org', 'Una', null, '20000000-0000-0000-0000-000000000001'),
  ('10000000-0000-0000-0000-000000000002', 'nia@example.org', 'Nia', null, '20000000-0000-0000-0000-000000000002'),
  ('10000000-0000-0000-0000-000000000003', 'oli@example.org', 'Oli', null, '20000000-0000-0000-0000-000000000003'),
  ('10000000-0000-0000-0000-000000000004', 'abe@example.org', 'Abe', null, '20000000-0000-0000-0000-000000000004'),
  ('10000000-0000-0000-0000-000000000005', 'fay@example.org', 'Fay', null, '20000000-0000-0000-0000-000000000005'),
  ('10000000-0000-0000-0000-000000000006', 'del@example.org', 'Del', null, '20000000-0000-0000-0000-000000000006');
insert into public.admins (person_id) values ('10000000-0000-0000-0000-0000000000a1');
insert into public.referrals (referrer_id, referred_email, invite_token) values
  ('10000000-0000-0000-0000-000000000001', 'fay@example.org', '30000000-0000-0000-0000-000000000005'),
  ('10000000-0000-0000-0000-000000000001', 'stranger@example.org', '30000000-0000-0000-0000-000000000099');

create schema t;
grant usage on schema t to public;
create function t.ok(p_name text, p_ok boolean) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAIL %', p_name; end if;
  raise notice 'ok  %', p_name;
end;
$$;
create function t.why(p uuid) returns text language sql security definer as $$
  select unsubscribe_why from public.people where id = p
$$;
create function t.raises(p_sql text, p_state text) returns boolean language plpgsql as $$
begin
  execute p_sql;
  return false;
exception when others then
  return sqlstate = p_state;
end;
$$;
grant execute on all functions in schema t to public;

-- ---------- Privileges ----------
select t.ok('anon can give a reason', has_function_privilege('anon', 'public.give_unsubscribe_reason(uuid, text)', 'execute'));
select t.ok('authenticated can give a reason', has_function_privilege('authenticated', 'public.give_unsubscribe_reason(uuid, text)', 'execute'));
select t.ok('anon cannot call the trigger function', not has_function_privilege('anon', 'public.clear_unsubscribe_why()', 'execute'));
select t.ok('authenticated cannot call the trigger function', not has_function_privilege('authenticated', 'public.clear_unsubscribe_why()', 'execute'));
select t.ok('the old functions keep their signature',
  has_function_privilege('anon', 'public.unsubscribe_by_token(uuid)', 'execute')
  and has_function_privilege('anon', 'public.resubscribe_by_token(uuid)', 'execute'));

set role anon;

-- ---------- Una: unsubscribes and answers ----------
select t.ok('nothing saved before unsubscribing', public.give_unsubscribe_reason('20000000-0000-0000-0000-000000000001', 'done') = false);
select t.ok('still nothing stored', t.why('10000000-0000-0000-0000-000000000001') is null);
select t.ok('unsubscribe works as before', public.unsubscribe_by_token('20000000-0000-0000-0000-000000000001') = 'Una');
select t.ok('a valid answer saves', public.give_unsubscribe_reason('20000000-0000-0000-0000-000000000001', 'too-many'));
select t.ok('and is stored', t.why('10000000-0000-0000-0000-000000000001') = 'too-many');
select t.ok('a second answer is refused', public.give_unsubscribe_reason('20000000-0000-0000-0000-000000000001', 'done') = false);
select t.ok('the first answer is kept', t.why('10000000-0000-0000-0000-000000000001') = 'too-many');
select t.ok('unsubscribing again keeps it', public.unsubscribe_by_token('20000000-0000-0000-0000-000000000001') = 'Una'
  and t.why('10000000-0000-0000-0000-000000000001') = 'too-many');
select t.ok('resubscribe works as before', public.resubscribe_by_token('20000000-0000-0000-0000-000000000001') = 'Una');
select t.ok('resubscribing clears the answer', t.why('10000000-0000-0000-0000-000000000001') is null);
select public.unsubscribe_by_token('20000000-0000-0000-0000-000000000001');
select t.ok('a new unsubscribe takes a new answer', public.give_unsubscribe_reason('20000000-0000-0000-0000-000000000001', 'not-relevant')
  and t.why('10000000-0000-0000-0000-000000000001') = 'not-relevant');

-- ---------- Nia: invalid answers, and no answer ----------
select public.unsubscribe_by_token('20000000-0000-0000-0000-000000000002');
select t.ok('an unknown answer is refused', public.give_unsubscribe_reason('20000000-0000-0000-0000-000000000002', 'spam') = false);
select t.ok('a null answer is refused', public.give_unsubscribe_reason('20000000-0000-0000-0000-000000000002', null) = false);
select t.ok('an empty answer is refused', public.give_unsubscribe_reason('20000000-0000-0000-0000-000000000002', '') = false);
select t.ok('nothing stored for them', t.why('10000000-0000-0000-0000-000000000002') is null);
reset role;
select t.ok('the answer is optional: still unsubscribed',
  (select unsubscribed_at is not null and unsubscribe_reason = 'self' from public.people where id = '10000000-0000-0000-0000-000000000002'));
set role anon;

-- ---------- Unknown tokens answer like the siblings ----------
select t.ok('unknown token: unsubscribe gives null', public.unsubscribe_by_token('99999999-0000-0000-0000-000000000000') is null);
select t.ok('unknown token: give reason gives false', public.give_unsubscribe_reason('99999999-0000-0000-0000-000000000000', 'done') = false);
select t.ok('invite token for someone who is not a person: false', public.give_unsubscribe_reason('30000000-0000-0000-0000-000000000099', 'done') = false);

-- ---------- Fay: a friend who joined, from her invite's link ----------
select public.unsubscribe_by_token('30000000-0000-0000-0000-000000000005');
select t.ok('an invite token saves on the person', public.give_unsubscribe_reason('30000000-0000-0000-0000-000000000005', 'done')
  and t.why('10000000-0000-0000-0000-000000000005') = 'done');

reset role;

-- ---------- The check constraint ----------
select t.ok('the column refuses other values',
  t.raises($$update public.people set unsubscribe_why = 'spam' where id = '10000000-0000-0000-0000-000000000002'$$, '23514'));

-- ---------- Oli: an admin unsubscribe stores no answer ----------
do $$ begin
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
  perform set_config('request.jwt.claims',
    jsonb_build_object('amr', jsonb_build_array(jsonb_build_object('method', 'otp', 'timestamp', extract(epoch from now())::bigint)))::text, false);
end $$;
set role authenticated;
select public.unsubscribe_member('10000000-0000-0000-0000-000000000003');
reset role;
set role anon;
select t.ok('admin unsubscribe: a reason is refused', public.give_unsubscribe_reason('20000000-0000-0000-0000-000000000003', 'done') = false);
select t.ok('admin unsubscribe: nothing stored', t.why('10000000-0000-0000-0000-000000000003') is null);
reset role;

-- ---------- Abe: a spam complaint or import stores none either ----------
update public.people set unsubscribed_at = now(), unsubscribe_reason = 'complaint' where id = '10000000-0000-0000-0000-000000000004';
set role anon;
select t.ok('complaint: a reason is refused', public.give_unsubscribe_reason('20000000-0000-0000-0000-000000000004', 'done') = false);
reset role;

-- ---------- Any path that clears unsubscribed_at clears the answer ----------
update public.people set unsubscribed_at = null, unsubscribe_reason = null where id = '10000000-0000-0000-0000-000000000005';
select t.ok('a direct clear empties it', t.why('10000000-0000-0000-0000-000000000005') is null);

-- ---------- Del: delete_people clears it with the rest ----------
set role anon;
select public.unsubscribe_by_token('20000000-0000-0000-0000-000000000006');
select public.give_unsubscribe_reason('20000000-0000-0000-0000-000000000006', 'done');
reset role;
select t.ok('Del answered', t.why('10000000-0000-0000-0000-000000000006') = 'done');
set role authenticated;
select public.delete_people(array['10000000-0000-0000-0000-000000000006'::uuid]);
reset role;
select t.ok('deleting clears the answer', t.why('10000000-0000-0000-0000-000000000006') is null
  and (select deleted_at is not null from public.people where id = '10000000-0000-0000-0000-000000000006'));
set role anon;
select t.ok('the old link gives nothing after delete', public.give_unsubscribe_reason('20000000-0000-0000-0000-000000000006', 'done') = false);
reset role;

select 'PASSED';
