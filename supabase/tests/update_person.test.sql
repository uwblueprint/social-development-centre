-- Tests for 20261203000400_update_person.sql: who may call update_person, names, emails, what happens to someone
-- unsubscribed, bounced or paying, and deleted people. Each check raises if it fails.

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@example.org'),
  ('00000000-0000-0000-0000-0000000000a2', 'bea@example.org'),
  ('00000000-0000-0000-0000-0000000000b1', 'mel@example.org');
insert into public.people (id, email, first_name, last_name, user_id) values
  ('10000000-0000-0000-0000-0000000000a1', 'admin@example.org', 'Ada', 'Admin', '00000000-0000-0000-0000-0000000000a1'),
  ('10000000-0000-0000-0000-0000000000a2', 'bea@example.org', 'Bea', 'Boss', '00000000-0000-0000-0000-0000000000a2'),
  ('10000000-0000-0000-0000-0000000000b1', 'mel@example.org', 'Mel', 'Member', '00000000-0000-0000-0000-0000000000b1'),
  ('10000000-0000-0000-0000-0000000000b2', 'nia@example.org', 'Nia', null, null),
  ('10000000-0000-0000-0000-0000000000b3', 'uma@example.org', 'Uma', 'Unsub', null),
  ('10000000-0000-0000-0000-0000000000b4', 'bo@example.org', 'Bo', 'Bounced', null),
  ('10000000-0000-0000-0000-0000000000b5', 'del@example.org', 'Del', 'Deleted', null),
  ('10000000-0000-0000-0000-0000000000b6', 'pat@example.org', 'Pat', 'Payer', null);
insert into public.admins (person_id) values ('10000000-0000-0000-0000-0000000000a1'), ('10000000-0000-0000-0000-0000000000a2');
insert into public.memberships (person_id, join_emails)
select id, false from public.people where email in ('mel@example.org', 'nia@example.org', 'uma@example.org', 'bo@example.org', 'del@example.org', 'pat@example.org', 'bea@example.org');
update public.people set unsubscribed_at = now(), unsubscribe_reason = 'self' where email = 'uma@example.org';
update public.people set bounced_at = now(), bounce_detail = 'mailbox full' where email = 'bo@example.org';
insert into public.suppressed_emails (email_hash, reason) values (public.email_hash('stopped@example.org'), 'unsubscribed');
insert into public.subscriptions (person_id, paypal_subscription_id, paypal_plan_id, status)
values ('10000000-0000-0000-0000-0000000000b6', 'I-PAT', 'P-1', 'active');
insert into public.payments (person_id, paypal_transaction_id, kind, amount_cents, currency, paid_at)
values ('10000000-0000-0000-0000-0000000000b6', 'TX-PAT', 'payment', 2500, 'CAD', now());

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
create function t.edits(p uuid) returns text language sql security definer as $$
  select coalesce(string_agg(kind || ':' || was || ':' || coalesce(by_person_id::text, '-'), ', ' order by id), '') from public.person_edits where person_id = p $$;
grant execute on all functions in schema t to public;

-- ---------- who may call ----------
set role anon;
select t.ok('the public is refused', t.refused($$select public.update_person('10000000-0000-0000-0000-0000000000b1', 'X', 'Y', 'mel@example.org', 'Mel', 'Member', 'mel@example.org')$$));
reset role;
select t.sign_in('00000000-0000-0000-0000-0000000000b1');
select t.ok('a member is refused', t.refused($$select public.update_person('10000000-0000-0000-0000-0000000000b1', 'X', 'Y', 'mel@example.org', 'Mel', 'Member', 'mel@example.org')$$));
select t.ok('a member reads no edits', (select count(*) from public.person_edits) = 0);
reset role;
select t.ok('anon can''t execute', not has_function_privilege('anon', 'public.update_person(uuid,text,text,text,text,text,text)', 'execute'));
select t.ok('signed-in admins can', has_function_privilege('authenticated', 'public.update_person(uuid,text,text,text,text,text,text)', 'execute'));
select t.ok('nobody calls the trigger function', not has_function_privilege('authenticated', 'public.forget_person_edits()', 'execute'));
select t.ok('nobody writes person_edits directly', not has_table_privilege('authenticated', 'public.person_edits', 'insert')
  and not has_table_privilege('anon', 'public.person_edits', 'select'));
select t.eq('nothing changed', t.person('10000000-0000-0000-0000-0000000000b1'), 'Mel|Member|mel@example.org');

-- ---------- names ----------
select t.ada();
select t.eq('unchanged', public.update_person('10000000-0000-0000-0000-0000000000b1', ' Mel ', 'Member', ' MEL@example.org ', 'Mel', 'Member', 'mel@example.org'), 'unchanged');
select t.eq('name edited', public.update_person('10000000-0000-0000-0000-0000000000b1', ' Melanie ', ' Member-Smith ', 'mel@example.org', 'Mel', 'Member', 'mel@example.org'), 'updated');
select t.eq('a stale form saves nothing', public.update_person('10000000-0000-0000-0000-0000000000b1', 'Mel', 'Other', 'mel@example.org', 'Mel', 'Member', 'mel@example.org'), 'changed');
select t.eq('a stale email saves nothing', public.update_person('10000000-0000-0000-0000-0000000000b1', 'Melanie', 'Member-Smith', 'mel@example.org', 'Melanie', 'Member-Smith', 'old@example.org'), 'changed');
select t.eq('first name required', public.update_person('10000000-0000-0000-0000-0000000000b1', '  ', 'Member-Smith', 'mel@example.org', 'Melanie', 'Member-Smith', 'mel@example.org'), 'invalid_name');
select t.eq('first name null', public.update_person('10000000-0000-0000-0000-0000000000b1', null, 'Member-Smith', 'mel@example.org', 'Melanie', 'Member-Smith', 'mel@example.org'), 'invalid_name');
select t.eq('first name too long', public.update_person('10000000-0000-0000-0000-0000000000b1', repeat('a', 101), 'Member-Smith', 'mel@example.org', 'Melanie', 'Member-Smith', 'mel@example.org'), 'invalid_name');
select t.eq('last name too long', public.update_person('10000000-0000-0000-0000-0000000000b1', 'Melanie', repeat('a', 101), 'mel@example.org', 'Melanie', 'Member-Smith', 'mel@example.org'), 'invalid_name');
select t.eq('100 characters fit', public.update_person('10000000-0000-0000-0000-0000000000b2', repeat('é', 100), repeat('b', 100), 'nia@example.org', 'Nia', '', 'nia@example.org'), 'updated');
select t.eq('last name cleared', public.update_person('10000000-0000-0000-0000-0000000000b2', 'Nia', '', 'nia@example.org', repeat('é', 100), repeat('b', 100), 'nia@example.org'), 'updated');
select t.eq('unknown person', public.update_person('10000000-0000-0000-0000-00000000dead', 'X', 'Y', 'x@example.org', 'X', 'Y', 'x@example.org'), 'not_found');
select t.ok('an admin reads the edits', (select count(*) from public.person_edits) = 3);
reset role;
select t.eq('stored trimmed', t.person('10000000-0000-0000-0000-0000000000b1'), 'Melanie|Member-Smith|mel@example.org');
select t.eq('no last name is stored as none', t.person('10000000-0000-0000-0000-0000000000b2'), 'Nia|-|nia@example.org');
select t.eq('one name edit, with who', t.edits('10000000-0000-0000-0000-0000000000b1'), 'name:Mel Member:10000000-0000-0000-0000-0000000000a1');
select t.ok('a name edit keeps the sign-in', (select user_id is not null from public.people where id = '10000000-0000-0000-0000-0000000000b1'));
select t.ok('an earlier name with no last name', (select count(*) from public.person_edits where person_id = '10000000-0000-0000-0000-0000000000b2' and was = 'Nia') = 1);

-- ---------- email ----------
select t.ada();
select t.eq('not an address', public.update_person('10000000-0000-0000-0000-0000000000b1', 'Melanie', 'Member-Smith', 'mel@', 'Melanie', 'Member-Smith', 'mel@example.org'), 'invalid_email');
select t.eq('no address', public.update_person('10000000-0000-0000-0000-0000000000b1', 'Melanie', 'Member-Smith', null, 'Melanie', 'Member-Smith', 'mel@example.org'), 'invalid_email');
select t.eq('mailto', public.update_person('10000000-0000-0000-0000-0000000000b1', 'Melanie', 'Member-Smith', 'mailto:m@example.org', 'Melanie', 'Member-Smith', 'mel@example.org'), 'invalid_email');
select t.eq('too long', public.update_person('10000000-0000-0000-0000-0000000000b1', 'Melanie', 'Member-Smith', repeat('a', 249) || '@x.org', 'Melanie', 'Member-Smith', 'mel@example.org'), 'invalid_email');
select t.eq('someone else has it', public.update_person('10000000-0000-0000-0000-0000000000b1', 'Melanie', 'Member-Smith', ' NIA@example.org', 'Melanie', 'Member-Smith', 'mel@example.org'), 'email_taken');
select t.eq('an admin who isn''t on People has it', public.update_person('10000000-0000-0000-0000-0000000000b1', 'Melanie', 'Member-Smith', 'admin@example.org', 'Melanie', 'Member-Smith', 'mel@example.org'), 'email_taken');
select t.eq('an admin''s address is locked', public.update_person('10000000-0000-0000-0000-0000000000a2', 'Bea', 'Boss', 'bea2@example.org', 'Bea', 'Boss', 'bea@example.org'), 'admin_email_locked');
select t.eq('an admin''s name can change', public.update_person('10000000-0000-0000-0000-0000000000a2', 'Beatrice', 'Boss', 'bea@example.org', 'Bea', 'Boss', 'bea@example.org'), 'updated');
reset role;
select t.eq('refusals stored nothing', t.person('10000000-0000-0000-0000-0000000000b1'), 'Melanie|Member-Smith|mel@example.org');
select t.eq('the admin kept their address and sign-in', t.person('10000000-0000-0000-0000-0000000000a2') || '|' || (select (user_id is not null)::text from public.people where id = '10000000-0000-0000-0000-0000000000a2'), 'Beatrice|Boss|bea@example.org|true');

select t.ada();
select t.eq('email and name together', public.update_person('10000000-0000-0000-0000-0000000000b1', 'Mel', 'Member-Smith', ' Mel.New@Example.org ', 'Melanie', 'Member-Smith', 'mel@example.org'), 'updated_final');
reset role;
select t.eq('stored lowercased', t.person('10000000-0000-0000-0000-0000000000b1'), 'Mel|Member-Smith|mel.new@example.org');
select t.eq('both edits recorded', t.edits('10000000-0000-0000-0000-0000000000b1'),
  'name:Mel Member:10000000-0000-0000-0000-0000000000a1, email:mel@example.org:10000000-0000-0000-0000-0000000000a1, name:Melanie Member-Smith:10000000-0000-0000-0000-0000000000a1');
select t.ok('the old sign-in is unlinked', (select user_id is null from public.people where id = '10000000-0000-0000-0000-0000000000b1'));
select t.ok('still subscribed', (select unsubscribed_at is null from public.people where id = '10000000-0000-0000-0000-0000000000b1'));
select t.ok('the old address is not remembered for someone subscribed', not exists (select 1 from public.suppressed_emails where email_hash = public.email_hash('mel@example.org')));

-- The freed address can be taken by someone else, and theirs can't be taken back.
select t.ada();
select t.eq('the freed address is free', public.update_person('10000000-0000-0000-0000-0000000000b2', 'Nia', '', 'mel@example.org', 'Nia', '', 'nia@example.org'), 'updated');
select t.eq('undo is refused once taken', public.update_person('10000000-0000-0000-0000-0000000000b1', 'Mel', 'Member-Smith', 'mel@example.org', 'Mel', 'Member-Smith', 'mel.new@example.org'), 'email_taken');
reset role;

-- ---------- unsubscribed, bounced, suppressed ----------
select t.ada();
select t.eq('unsubscribed person gets a new address', public.update_person('10000000-0000-0000-0000-0000000000b3', 'Uma', 'Unsub', 'uma.new@example.org', 'Uma', 'Unsub', 'uma@example.org'), 'updated');
select t.eq('bounced person gets a new address', public.update_person('10000000-0000-0000-0000-0000000000b4', 'Bo', 'Bounced', 'bo.new@example.org', 'Bo', 'Bounced', 'bo@example.org'), 'updated_final');
select t.eq('a name edit', public.update_person('10000000-0000-0000-0000-0000000000b4', 'Bob', 'Bounced', 'bo.new@example.org', 'Bo', 'Bounced', 'bo.new@example.org'), 'updated');
select t.eq('an address on the unsubscribe list', public.update_person('10000000-0000-0000-0000-0000000000b6', 'Pat', 'Payer', 'stopped@example.org', 'Pat', 'Payer', 'pat@example.org'), 'updated_final');
reset role;
select t.ok('still unsubscribed, same reason', (select unsubscribed_at is not null and unsubscribe_reason = 'self' from public.people where id = '10000000-0000-0000-0000-0000000000b3'));
select t.ok('the unsubscribed old address is remembered', exists (select 1 from public.suppressed_emails where email_hash = public.email_hash('uma@example.org') and reason = 'unsubscribed'));
select t.ok('the bounce cleared with the address', (select bounced_at is null and bounce_detail is null from public.people where id = '10000000-0000-0000-0000-0000000000b4'));
select t.ok('the suppressed address starts unsubscribed', (select unsubscribed_at is not null and unsubscribe_reason = 'imported' from public.people where id = '10000000-0000-0000-0000-0000000000b6'));

-- ---------- someone paying through PayPal ----------
select t.ok('their subscription and payment stay theirs',
  (select count(*) from public.subscriptions where person_id = '10000000-0000-0000-0000-0000000000b6' and status = 'active') = 1
  and (select count(*) from public.payments where person_id = '10000000-0000-0000-0000-0000000000b6') = 1
  and (select count(*) from public.memberships where person_id = '10000000-0000-0000-0000-0000000000b6') = 1);

-- ---------- deleted people ----------
select t.ada();
select t.eq('edited before deleting', public.update_person('10000000-0000-0000-0000-0000000000b5', 'Delia', 'Deleted', 'delia@example.org', 'Del', 'Deleted', 'del@example.org'), 'updated');
select t.ok('deleted', public.delete_people(array['10000000-0000-0000-0000-0000000000b5']::uuid[]) = 1);
select t.eq('a deleted person can''t be edited', public.update_person('10000000-0000-0000-0000-0000000000b5', 'X', 'Y', 'x@example.org', '', '', 'deleted+10000000-0000-0000-0000-0000000000b5@invalid'), 'not_found');
select t.eq('a deleted person''s placeholder can''t be taken', public.update_person('10000000-0000-0000-0000-0000000000b4', 'Bob', 'Bounced', 'deleted+10000000-0000-0000-0000-0000000000b5@invalid', 'Bob', 'Bounced', 'bo.new@example.org'), 'invalid_email');
reset role;
select t.eq('their earlier name and address are gone', t.edits('10000000-0000-0000-0000-0000000000b5'), '');
select t.ok('other people''s edits stay', (select count(*) from public.person_edits) > 0);

select 'ALL UPDATE PERSON TESTS PASSED';
