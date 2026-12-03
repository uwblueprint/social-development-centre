-- More tests for 20261203000400_update_person.sql: white space, editing someone with no first name, what an edit
-- remembers as unsubscribed and what Undo takes back, edits that can't be undone, a join waiting on PayPal, and
-- deleting someone whose email was edited. Each check raises if it fails.

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@example.org'),
  ('00000000-0000-0000-0000-0000000000a2', 'bea@example.org'),
  ('00000000-0000-0000-0000-0000000000b7', 'sig@example.org');
insert into public.people (id, email, first_name, last_name, user_id) values
  ('10000000-0000-0000-0000-0000000000a1', 'admin@example.org', 'Ada', 'Admin', '00000000-0000-0000-0000-0000000000a1'),
  ('10000000-0000-0000-0000-0000000000a2', 'bea@example.org', 'Bea', 'Boss', '00000000-0000-0000-0000-0000000000a2'),
  ('10000000-0000-0000-0000-0000000000b1', 'x@example.org', 'Dee', 'Deleted', null),
  ('10000000-0000-0000-0000-0000000000b2', 'uma@example.org', 'Uma', 'Unsub', null),
  ('10000000-0000-0000-0000-0000000000b3', 'bo@example.org', 'Bo', 'Bounced', null),
  ('10000000-0000-0000-0000-0000000000b4', 'sub@example.org', 'Sue', 'Subscribed', null),
  ('10000000-0000-0000-0000-0000000000b5', 'jo@example.org', 'Jo', 'Joining', null),
  ('10000000-0000-0000-0000-0000000000b6', 'tab@example.org', E'Tab\t', U&'Nbsp\00A0', null),
  ('10000000-0000-0000-0000-0000000000b7', 'sig@example.org', 'Sig', 'Signed', '00000000-0000-0000-0000-0000000000b7'),
  ('10000000-0000-0000-0000-0000000000b8', 'noname@exmaple.org', null, null, null),
  ('10000000-0000-0000-0000-0000000000b9', 'other@example.org', 'Otto', 'Other', null);
insert into public.admins (person_id) values ('10000000-0000-0000-0000-0000000000a1'), ('10000000-0000-0000-0000-0000000000a2');
insert into public.memberships (person_id, join_emails) select id, false from public.people where id::text like '10000000-0000-0000-0000-0000000000b%';
update public.people set unsubscribed_at = now(), unsubscribe_reason = 'self' where email = 'uma@example.org';
update public.people set bounced_at = now(), bounce_detail = 'mailbox full' where email = 'bo@example.org';
insert into public.suppressed_emails (email_hash, reason) values
  (public.email_hash('stopped@example.org'), 'unsubscribed'), (public.email_hash('before@example.org'), 'unsubscribed');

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
create function t.sign_in(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_user::text, false);
  perform set_config('request.jwt.claims',
    jsonb_build_object('amr', jsonb_build_array(jsonb_build_object('method', 'otp', 'timestamp', extract(epoch from now())::bigint)))::text, false);
  set role authenticated;
end;
$$;
create function t.ada() returns void language sql as $$ select t.sign_in('00000000-0000-0000-0000-0000000000a1') $$;
create function t.bea() returns void language sql as $$ select t.sign_in('00000000-0000-0000-0000-0000000000a2') $$;
create function t.refused(p_sql text) returns boolean language plpgsql as $$
begin
  execute p_sql;
  return false;
exception when others then
  return sqlstate = '42501';
end;
$$;
create function t.person(p uuid) returns text language sql security definer as $$
  select concat_ws('|', coalesce(first_name, '-'), coalesce(last_name, '-'), email) from public.people where id = p $$;
create function t.edits(p uuid) returns integer language sql security definer as $$
  select count(*)::integer from public.person_edits where person_id = p $$;
create function t.suppressed(p_email text) returns boolean language sql security definer as $$
  select exists (select 1 from public.suppressed_emails where email_hash = public.email_hash(p_email)) $$;
create function t.kept(p_email text) returns text language sql security definer as $$
  select (select count(*) from public.intake_submissions where lower(btrim(email)) = p_email) || ' intake, '
    || (select count(*) from public.join_requests where email = p_email) || ' joins, '
    || (select count(*) from public.page_visits where key_id = p_email) || ' visits' $$;
grant execute on all functions in schema t to public;

-- ---------- who may call ----------
set role anon;
select t.ok('undo: the public is refused', t.refused($$select public.undo_person_update('10000000-0000-0000-0000-0000000000b1', 'Dee', 'Deleted', 'x@example.org')$$));
reset role;
select t.sign_in('00000000-0000-0000-0000-0000000000b7');
select t.ok('undo: a member is refused', t.refused($$select public.undo_person_update('10000000-0000-0000-0000-0000000000b1', 'Dee', 'Deleted', 'x@example.org')$$));
select t.ok('trim_ws: a member is refused', t.refused($$select public.trim_ws(' a ')$$));
reset role;
select t.ok('anon can''t execute undo', not has_function_privilege('anon', 'public.undo_person_update(uuid,text,text,text)', 'execute'));
select t.ok('signed-in admins can', has_function_privilege('authenticated', 'public.undo_person_update(uuid,text,text,text)', 'execute'));
select t.ok('update_person is still admins'' only', not has_function_privilege('anon', 'public.update_person(uuid,text,text,text,text,text,text)', 'execute')
  and has_function_privilege('authenticated', 'public.update_person(uuid,text,text,text,text,text,text)', 'execute'));
select t.ok('delete_people is still admins'' only', not has_function_privilege('anon', 'public.delete_people(uuid[])', 'execute')
  and has_function_privilege('authenticated', 'public.delete_people(uuid[])', 'execute')
  and not exists (select 1 from pg_proc p, aclexplode(p.proacl) a where p.oid = 'public.delete_people(uuid[])'::regprocedure and a.grantee = 0));

-- ---------- 5. white space, trimmed as JavaScript's trim does ----------
select t.ok('trim_ws removes what String.trim removes', public.trim_ws(
  E'\t\n\r' || chr(11) || chr(12) || ' ' || U&'\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'
  || U&'a \00A0 b' || U&'\FEFF\3000\205F\202F\2029\2028\200A\2000\1680\00A0' || E' \f\v\r\n\t') = U&'a \00A0 b');
select t.ok('and nothing else', public.trim_ws(U&'\200Ba\200D') = U&'\200Ba\200D' and public.trim_ws('') = '' and public.trim_ws(null) is null);
select t.ada();
select t.eq('a stored name ending in a tab or a no-break space can be edited', public.update_person('10000000-0000-0000-0000-0000000000b6',
  'Tabitha', 'Nbsp', 'tab@example.org', 'Tab', 'Nbsp', 'tab@example.org'), 'updated');
select t.eq('given names are trimmed of the same', public.update_person('10000000-0000-0000-0000-0000000000b6',
  E'\tTabby' || U&'\00A0', U&'\3000Nbsp\FEFF', U&'\00A0TAB@example.org' || E'\t', E'Tabitha\n', U&'\00A0Nbsp', E'tab@example.org\r\n'), 'updated');
reset role;
select t.eq('stored trimmed', t.person('10000000-0000-0000-0000-0000000000b6'), 'Tabby|Nbsp|tab@example.org');
update public.people set first_name = E'Tabby\t' where id = '10000000-0000-0000-0000-0000000000b6';
select t.ada();
select t.eq('the same name with stored white space is no change', public.update_person('10000000-0000-0000-0000-0000000000b6',
  'Tabby', 'Nbsp', 'tab@example.org', 'Tabby', 'Nbsp', 'tab@example.org'), 'unchanged');

-- ---------- 6. only what changed is checked ----------
select t.eq('no first name: the email alone can be fixed', public.update_person('10000000-0000-0000-0000-0000000000b8',
  '', '', 'noname@example.org', '', '', 'noname@exmaple.org'), 'updated');
select t.eq('no first name: a last name alone is refused', public.update_person('10000000-0000-0000-0000-0000000000b8',
  '', 'Lastname', 'noname@example.org', '', '', 'noname@example.org'), 'invalid_name');
select t.eq('no first name: giving one works', public.update_person('10000000-0000-0000-0000-0000000000b8',
  'Noa', '', 'noname@example.org', '', '', 'noname@example.org'), 'updated');
select t.eq('a first name can''t be cleared', public.update_person('10000000-0000-0000-0000-0000000000b8',
  ' ', '', 'noname@example.org', 'Noa', '', 'noname@example.org'), 'invalid_name');
reset role;
select t.eq('stored', t.person('10000000-0000-0000-0000-0000000000b8'), 'Noa|-|noname@example.org');
update public.people set first_name = repeat('n', 120) where id = '10000000-0000-0000-0000-0000000000b8';
select t.ada();
select t.eq('a stored name that is too long doesn''t stop an email fix', public.update_person('10000000-0000-0000-0000-0000000000b8',
  repeat('n', 120), '', 'noname2@example.org', repeat('n', 120), '', 'noname@example.org'), 'updated');
reset role;

-- ---------- 2. what an edit remembers as unsubscribed, and Undo ----------
select t.ada();
select t.eq('refused: the address is taken', public.update_person('10000000-0000-0000-0000-0000000000b2', 'Uma', 'Unsub', 'other@example.org', 'Uma', 'Unsub', 'uma@example.org'), 'email_taken');
reset role;
select t.ok('a refused save remembers nothing', not t.suppressed('uma@example.org'));
select t.ada();
select t.eq('unsubscribed: x to a typo', public.update_person('10000000-0000-0000-0000-0000000000b2', 'Uma', 'Unsub', 'uma@exmaple.org', 'Uma', 'Unsub', 'uma@example.org'), 'updated');
reset role;
select t.ok('the old address is remembered', t.suppressed('uma@example.org') and not t.suppressed('uma@exmaple.org'));
select t.ok('the edit keeps what it added', (select suppressed_hash = public.email_hash('uma@example.org') and undoable and save_id is not null
  from public.person_edits where person_id = '10000000-0000-0000-0000-0000000000b2' and kind = 'email'));
select t.bea();
select t.eq('another admin can''t undo it', public.undo_person_update('10000000-0000-0000-0000-0000000000b2', 'Uma', 'Unsub', 'uma@exmaple.org'), 'changed');
select t.ada();
select t.eq('a screen showing something else can''t undo it', public.undo_person_update('10000000-0000-0000-0000-0000000000b2', 'Uma', 'Unsub', 'uma@example.org'), 'changed');
select t.eq('undo', public.undo_person_update('10000000-0000-0000-0000-0000000000b2', ' Uma ', 'Unsub', ' UMA@exmaple.org '), 'undone');
select t.eq('undo twice', public.undo_person_update('10000000-0000-0000-0000-0000000000b2', 'Uma', 'Unsub', 'uma@example.org'), 'changed');
reset role;
select t.eq('back as they were', t.person('10000000-0000-0000-0000-0000000000b2'), 'Uma|Unsub|uma@example.org');
select t.ok('neither address is remembered', not t.suppressed('uma@example.org') and not t.suppressed('uma@exmaple.org'));
select t.ok('still unsubscribed, same reason', (select unsubscribed_at is not null and unsubscribe_reason = 'self' from public.people where id = '10000000-0000-0000-0000-0000000000b2'));
select t.ok('no Activity line is left', t.edits('10000000-0000-0000-0000-0000000000b2') = 0);

-- An address that was already remembered before the edit is not the edit's to forget.
update public.people set email = 'before@example.org' where id = '10000000-0000-0000-0000-0000000000b2';
select t.ada();
select t.eq('from an address already remembered', public.update_person('10000000-0000-0000-0000-0000000000b2', 'Uma', 'Unsub', 'uma2@example.org', 'Uma', 'Unsub', 'before@example.org'), 'updated');
select t.eq('undo', public.undo_person_update('10000000-0000-0000-0000-0000000000b2', 'Uma', 'Unsub', 'uma2@example.org'), 'undone');
reset role;
select t.ok('a row that was there before stays', t.suppressed('before@example.org'));
select t.eq('and they are back', t.person('10000000-0000-0000-0000-0000000000b2'), 'Uma|Unsub|before@example.org');

-- A name and an email in one save are undone together; an earlier save is not.
select t.ada();
select t.eq('a name edit', public.update_person('10000000-0000-0000-0000-0000000000b4', 'Susan', 'Subscribed', 'sub@example.org', 'Sue', 'Subscribed', 'sub@example.org'), 'updated');
select t.eq('then name and email', public.update_person('10000000-0000-0000-0000-0000000000b4', 'Suzy', '', 'suzy@example.org', 'Susan', 'Subscribed', 'sub@example.org'), 'updated');
select t.eq('undo the latest', public.undo_person_update('10000000-0000-0000-0000-0000000000b4', 'Suzy', '', 'suzy@example.org'), 'undone');
reset role;
select t.eq('back to the save before', t.person('10000000-0000-0000-0000-0000000000b4'), 'Susan|Subscribed|sub@example.org');
select t.ok('whose line stays', t.edits('10000000-0000-0000-0000-0000000000b4') = 1);
select t.ok('a subscribed person''s edit remembered nothing', not t.suppressed('sub@example.org') and not t.suppressed('suzy@example.org'));
select t.ada();
select t.eq('to an address', public.update_person('10000000-0000-0000-0000-0000000000b4', 'Susan', 'Subscribed', 'susan@example.org', 'Susan', 'Subscribed', 'sub@example.org'), 'updated');
select t.eq('someone takes the old one', public.update_person('10000000-0000-0000-0000-0000000000b9', 'Otto', 'Other', 'sub@example.org', 'Otto', 'Other', 'other@example.org'), 'updated');
select t.eq('undo is refused once the old address is taken', public.undo_person_update('10000000-0000-0000-0000-0000000000b4', 'Susan', 'Subscribed', 'susan@example.org'), 'email_taken');
reset role;
select t.eq('and nothing moved', t.person('10000000-0000-0000-0000-0000000000b4'), 'Susan|Subscribed|susan@example.org');

-- ---------- 3. edits that can't be undone ----------
select t.ada();
select t.eq('a bounce cleared', public.update_person('10000000-0000-0000-0000-0000000000b3', 'Bo', 'Bounced', 'bo2@example.org', 'Bo', 'Bounced', 'bo@example.org'), 'updated_final');
select t.eq('can''t be undone', public.undo_person_update('10000000-0000-0000-0000-0000000000b3', 'Bo', 'Bounced', 'bo2@example.org'), 'changed');
select t.eq('a sign-in unlinked', public.update_person('10000000-0000-0000-0000-0000000000b7', 'Sig', 'Signed', 'sig2@example.org', 'Sig', 'Signed', 'sig@example.org'), 'updated_final');
select t.eq('can''t be undone', public.undo_person_update('10000000-0000-0000-0000-0000000000b7', 'Sig', 'Signed', 'sig2@example.org'), 'changed');
select t.eq('an address that brings an unsubscribe', public.update_person('10000000-0000-0000-0000-0000000000b9', 'Otto', 'Other', 'stopped@example.org', 'Otto', 'Other', 'sub@example.org'), 'updated_final');
select t.eq('can''t be undone', public.undo_person_update('10000000-0000-0000-0000-0000000000b9', 'Otto', 'Other', 'stopped@example.org'), 'changed');
select t.eq('a name edit by someone with a sign-in can be', public.update_person('10000000-0000-0000-0000-0000000000a2', 'Beatrice', 'Boss', 'bea@example.org', 'Bea', 'Boss', 'bea@example.org'), 'updated');
select t.eq('undone', public.undo_person_update('10000000-0000-0000-0000-0000000000a2', 'Beatrice', 'Boss', 'bea@example.org'), 'undone');
reset role;
select t.eq('each stays as edited', t.person('10000000-0000-0000-0000-0000000000b3') || ' ' || t.person('10000000-0000-0000-0000-0000000000b7') || ' ' || t.person('10000000-0000-0000-0000-0000000000b9'),
  'Bo|Bounced|bo2@example.org Sig|Signed|sig2@example.org Otto|Other|stopped@example.org');
select t.ok('the admin keeps their sign-in', (select user_id is not null and first_name = 'Bea' from public.people where id = '10000000-0000-0000-0000-0000000000a2'));

-- ---------- 4. a join waiting on PayPal moves with the address ----------
select t.ok('begin_join for jo@', public.begin_join('I-JO', 'P-1', (select id from public.tiers order by position limit 1), 'Jo', 'Joining', 'jo@example.org'));
select t.ada();
select t.eq('the email is changed while PayPal waits', public.update_person('10000000-0000-0000-0000-0000000000b5', 'Jo', 'Joining', 'jo.new@example.org', 'Jo', 'Joining', 'jo@example.org'), 'updated_final');
select t.eq('can''t be undone', public.undo_person_update('10000000-0000-0000-0000-0000000000b5', 'Jo', 'Joining', 'jo.new@example.org'), 'changed');
reset role;
select t.eq('the waiting join moved', t.kept('jo@example.org') || ' / ' || t.kept('jo.new@example.org'), '0 intake, 0 joins, 0 visits / 0 intake, 1 joins, 0 visits');
select t.eq('complete_join', public.complete_join('I-JO'), 'joined');
select t.ok('nobody new was made for the old address', (select count(*) = 0 from public.people where email = 'jo@example.org'));
select t.ok('the subscription is theirs', (select person_id = '10000000-0000-0000-0000-0000000000b5' and status = 'active' from public.subscriptions where paypal_subscription_id = 'I-JO'));
select t.ok('begin_join for the new address is refused: they pay already', not public.begin_join('I-JO2', 'P-1', (select id from public.tiers order by position limit 1), 'Jo', 'Joining', 'jo.new@example.org'));
select t.ada();
select t.eq('edited again', public.update_person('10000000-0000-0000-0000-0000000000b5', 'Jo', 'Joining', 'jo.third@example.org', 'Jo', 'Joining', 'jo.new@example.org'), 'updated');
reset role;
select t.eq('their finished join request moves with them', t.kept('jo.new@example.org') || ' / ' || t.kept('jo.third@example.org'), '0 intake, 0 joins, 0 visits / 0 intake, 1 joins, 0 visits');

-- ---------- an old address already on the list as 'deleted' ----------
create function t.reason(p_email text) returns text language sql security definer as $$
  select coalesce((select reason from public.suppressed_emails where email_hash = public.email_hash(p_email)), '(none)') $$;
create function t.unsubscribed(p uuid) returns text language sql security definer as $$
  select coalesce((select unsubscribe_reason from public.people where id = p), '(subscribed)') $$;
create function t.responses(p uuid) returns integer language sql security definer as $$
  select count(*)::integer from public.survey_responses where person_id = p $$;
grant execute on all functions in schema t to public;
insert into public.people (id, email, first_name, last_name) values
  ('10000000-0000-0000-0000-0000000000c1', 'ula@example.org', 'Ula', 'Unsub'),
  ('10000000-0000-0000-0000-0000000000c2', 'lin@example.org', 'Lin', 'Linked'),
  ('10000000-0000-0000-0000-0000000000c3', 'ren@example.org', 'Ren', 'Restored'),
  ('10000000-0000-0000-0000-0000000000c4', 'sue2@example.org', 'Sue', 'Second'),
  ('10000000-0000-0000-0000-0000000000c5', 'otto2@example.org', 'Otto', 'Second'),
  ('10000000-0000-0000-0000-0000000000c6', 'jay@example.org', 'Jay', 'Stranger');
insert into public.memberships (person_id, join_emails) select id, false from public.people where id::text like '10000000-0000-0000-0000-0000000000c%';
update public.people set unsubscribed_at = now(), unsubscribe_reason = 'self' where id = '10000000-0000-0000-0000-0000000000c1';
insert into public.suppressed_emails (email_hash, reason) values (public.email_hash('ula@example.org'), 'deleted');
select t.ada();
select t.eq('unsubscribed, old address on the list as deleted', public.update_person('10000000-0000-0000-0000-0000000000c1', 'Ula', 'Unsub', 'ula9@example.org', 'Ula', 'Unsub', 'ula@example.org'), 'updated');
reset role;
select t.eq('the old address is now do-not-email', t.reason('ula@example.org'), 'unsubscribed');
insert into public.people (id, email, first_name) values ('10000000-0000-0000-0000-0000000000c9', 'ula@example.org', 'New');
select public.apply_suppression('10000000-0000-0000-0000-0000000000c9');
select t.eq('someone added with it starts unsubscribed', t.unsubscribed('10000000-0000-0000-0000-0000000000c9'), 'imported');
delete from public.people where id = '10000000-0000-0000-0000-0000000000c9';
select t.ada();
select t.eq('undo', public.undo_person_update('10000000-0000-0000-0000-0000000000c1', 'Ula', 'Unsub', 'ula9@example.org'), 'undone');
reset role;
select t.eq('the row is what it was before the edit', t.reason('ula@example.org'), 'deleted');
select t.eq('and they are back, unsubscribed as before', t.person('10000000-0000-0000-0000-0000000000c1') || ' ' || t.unsubscribed('10000000-0000-0000-0000-0000000000c1'), 'Ula|Unsub|ula@example.org self');

-- ---------- an edit that links intake answers can't be undone ----------
insert into public.intake_submissions (submission_id, first_name, last_name, email, form_source, answers) values
  ('55000000-0000-0000-0000-0000000000c3', 'Some', 'One', 'lin2@example.org', 'sdc-members', '{"hopes": "y"}');
select t.ok('setup: an unlinked response under the new address', (select count(*) = 1 from public.survey_responses where btrim(email) = 'lin2@example.org' and person_id is null));
select t.ada();
select t.eq('an edit that links intake answers', public.update_person('10000000-0000-0000-0000-0000000000c2', 'Lin', 'Linked', 'lin2@example.org', 'Lin', 'Linked', 'lin@example.org'), 'updated_final');
select t.eq('can''t be undone', public.undo_person_update('10000000-0000-0000-0000-0000000000c2', 'Lin', 'Linked', 'lin2@example.org'), 'changed');
reset role;
select t.eq('they keep the address and the answers', t.person('10000000-0000-0000-0000-0000000000c2') || ' ' || t.responses('10000000-0000-0000-0000-0000000000c2'), 'Lin|Linked|lin2@example.org 1');

-- ---------- Undo checks the unsubscribe list for the address they go back to ----------
select t.ada();
select t.eq('an edit', public.update_person('10000000-0000-0000-0000-0000000000c3', 'Ren', 'Restored', 'ren2@example.org', 'Ren', 'Restored', 'ren@example.org'), 'updated');
select t.ok('meanwhile the old address is imported as unsubscribed', (select remembered = 1 from public.import_unsubscribes(array['ren@example.org'])));
select t.eq('undo', public.undo_person_update('10000000-0000-0000-0000-0000000000c3', 'Ren', 'Restored', 'ren2@example.org'), 'undone');
reset role;
select t.eq('they come back unsubscribed', t.person('10000000-0000-0000-0000-0000000000c3') || ' ' || t.unsubscribed('10000000-0000-0000-0000-0000000000c3'), 'Ren|Restored|ren@example.org imported');

-- ---------- what is filed under an address moves with the person, so deleting them clears exactly theirs ----------
-- The plain case: Dee had x, then y, then z.
insert into public.intake_submissions (submission_id, first_name, last_name, email, form_source, answers) values
  ('55000000-0000-0000-0000-0000000000b1', 'Dee', 'Deleted', 'x@example.org', 'sdc-members', '{"hopes": "To garden"}');
insert into public.page_visits (person_id, key_id, page_key, total_ms, active_ms, left_via) values (gen_random_uuid(), 'x@example.org', 'welcome', 10, 5, 'next');
insert into public.subscriptions (id, paypal_subscription_id, paypal_plan_id, status) values ('20000000-0000-0000-0000-0000000000b1', 'I-DEE', 'P-1', 'cancelled');
insert into public.join_requests (subscription_id, first_name, last_name, email) values ('20000000-0000-0000-0000-0000000000b1', 'Dee', 'Deleted', 'x@example.org');
select t.eq('setup: kept under x', t.kept('x@example.org'), '1 intake, 1 joins, 1 visits');
select t.ada();
select t.eq('x to y', public.update_person('10000000-0000-0000-0000-0000000000b1', 'Dee', 'Deleted', 'y@example.org', 'Dee', 'Deleted', 'x@example.org'), 'updated');
reset role;
insert into public.intake_submissions (submission_id, first_name, last_name, email, form_source, answers) values
  ('55000000-0000-0000-0000-0000000000b2', 'Dee', 'Deleted', 'Y@example.org ', 'sdc-members', '{"hopes": "To garden"}');
insert into public.page_visits (person_id, key_id, page_key, total_ms, active_ms, left_via) values (gen_random_uuid(), 'y@example.org', 'welcome', 10, 5, 'next');
select t.ada();
select t.eq('y to z', public.update_person('10000000-0000-0000-0000-0000000000b1', 'Dee', 'Deleted', 'z@example.org', 'Dee', 'Deleted', 'y@example.org'), 'updated');
reset role;
insert into public.intake_submissions (submission_id, first_name, last_name, email, form_source, answers) values
  ('55000000-0000-0000-0000-0000000000b5', 'Dee', 'Deleted', 'z@example.org', 'sdc-members', '{"hopes": "To garden"}'),
  ('55000000-0000-0000-0000-0000000000b6', 'A', 'Stranger', 'x@example.org', 'sdc-members', '{"hopes": "Mine"}');
select t.ada();
select t.ok('deleted', public.delete_people(array['10000000-0000-0000-0000-0000000000b1']::uuid[]) = 1);
reset role;
select t.eq('what they filed under x is gone; a stranger''s later answers under x stay', t.kept('x@example.org'), '1 intake, 0 joins, 0 visits');
select t.ok('the one left is the stranger''s', (select count(*) = 1 from public.intake_submissions where submission_id = '55000000-0000-0000-0000-0000000000b6'));
select t.eq('nothing is left under y', t.kept('y@example.org'), '0 intake, 0 joins, 0 visits');
select t.eq('or under z', t.kept('z@example.org'), '0 intake, 0 joins, 0 visits');
select t.ok('or in person_edits', t.edits('10000000-0000-0000-0000-0000000000b1') = 0);

-- An address two people held in turn: Sue leaves sue2@, Otto takes it, files intake answers under it, and moves on.
insert into public.intake_submissions (submission_id, first_name, last_name, email, form_source, answers) values
  ('55000000-0000-0000-0000-0000000000d1', 'Sue', 'Second', 'sue2@example.org', 'sdc-members', '{"hopes": "Sue''s own"}');
select t.ada();
select t.eq('Sue leaves the address', public.update_person('10000000-0000-0000-0000-0000000000c4', 'Sue', 'Second', 'sue3@example.org', 'Sue', 'Second', 'sue2@example.org'), 'updated');
select t.eq('Otto takes it', public.update_person('10000000-0000-0000-0000-0000000000c5', 'Otto', 'Second', 'sue2@example.org', 'Otto', 'Second', 'otto2@example.org'), 'updated');
reset role;
insert into public.intake_submissions (submission_id, first_name, last_name, email, form_source, answers) values
  ('55000000-0000-0000-0000-0000000000d2', 'Otto', 'Second', 'sue2@example.org', 'sdc-members', '{"hopes": "To cook"}');
insert into public.page_visits (person_id, key_id, page_key, total_ms, active_ms, left_via) values (gen_random_uuid(), 'sue2@example.org', 'welcome', 10, 5, 'next');
select t.ok('setup: Otto''s answers are linked to him', t.responses('10000000-0000-0000-0000-0000000000c5') = 1);
select t.ada();
select t.eq('Otto moves on', public.update_person('10000000-0000-0000-0000-0000000000c5', 'Otto', 'Second', 'otto3@example.org', 'Otto', 'Second', 'sue2@example.org'), 'updated');
select t.ok('Sue deleted', public.delete_people(array['10000000-0000-0000-0000-0000000000c4']::uuid[]) = 1);
reset role;
select t.ok('Sue''s own intake answers under the old address are gone', (select count(*) = 0 from public.intake_submissions where submission_id = '55000000-0000-0000-0000-0000000000d1'));
select t.ok('Otto''s intake answers under it are still there', (select count(*) = 1 from public.intake_submissions where submission_id = '55000000-0000-0000-0000-0000000000d2'));
select t.eq('under his address now, with his page visit', t.kept('sue2@example.org') || ' / ' || t.kept('otto3@example.org'), '0 intake, 0 joins, 0 visits / 1 intake, 0 joins, 1 visits');
select t.ok('and his survey response', t.responses('10000000-0000-0000-0000-0000000000c5') = 1);
select t.ok('Otto is not deleted', (select deleted_at is null from public.people where id = '10000000-0000-0000-0000-0000000000c5'));
select t.ada();
select t.ok('Otto deleted', public.delete_people(array['10000000-0000-0000-0000-0000000000c5']::uuid[]) = 1);
reset role;
select t.eq('now what he filed goes', t.kept('otto3@example.org'), '0 intake, 0 joins, 0 visits');

-- A stranger files intake answers under the old address after the edit.
select t.ada();
select t.eq('Jay''s email is changed', public.update_person('10000000-0000-0000-0000-0000000000c6', 'Jay', 'Stranger', 'jay2@example.org', 'Jay', 'Stranger', 'jay@example.org'), 'updated');
reset role;
insert into public.intake_submissions (submission_id, first_name, last_name, email, form_source, answers) values
  ('55000000-0000-0000-0000-0000000000d3', 'Other', 'Human', 'jay@example.org', 'sdc-members', '{"hopes": "x"}');
select t.ada();
select t.ok('Jay deleted', public.delete_people(array['10000000-0000-0000-0000-0000000000c6']::uuid[]) = 1);
reset role;
select t.eq('the stranger''s answers stay', t.kept('jay@example.org'), '1 intake, 0 joins, 0 visits');
select t.ok('with the survey response made from them', (select count(*) = 1 from public.survey_responses where btrim(email) = 'jay@example.org'));

-- Someone whose email was never edited: everything under their address goes, as before.
insert into public.people (id, email, first_name) values ('10000000-0000-0000-0000-0000000000c7', 'plain@example.org', 'Plain');
insert into public.intake_submissions (submission_id, first_name, last_name, email, form_source, answers) values
  ('55000000-0000-0000-0000-0000000000d4', 'Plain', 'Person', 'plain@example.org', 'sdc-members', '{"hopes": "x"}');
select t.ada();
select t.ok('deleted', public.delete_people(array['10000000-0000-0000-0000-0000000000c7']::uuid[]) = 1);
reset role;
select t.eq('nothing left', t.kept('plain@example.org'), '0 intake, 0 joins, 0 visits');
select t.ok('everyone else''s edits stay', (select count(*) > 0 from public.person_edits));

select 'ALL EDIT PERSON FIXES TESTS PASSED';
