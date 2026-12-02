-- memberJoins carries the signup link's name (20261202002000_unsubscribe_notification_admin.sql). Each check raises if it fails.

insert into public.signup_links (id, name, slug) values ('40000000-0000-0000-0000-000000000001', 'Fall fair', 'fall-fair');

create schema t;
create function t.ok(p_name text, p_ok boolean) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAIL %', p_name; end if;
  raise notice 'ok  %', p_name;
end;
$$;
create function t.tier(p_name text) returns uuid language sql as $$ select id from public.tiers where name = p_name $$;
create function t.joined(p_email text) returns jsonb language sql as $$
  select n.data from public.admin_notifications n
  join public.people p on p.id = (n.data -> 'person' ->> 'id')::uuid
  where n.type = 'memberJoins' and p.email = p_email
  order by n.created_at desc limit 1
$$;

select public.begin_join('I-1', 'P-GOLD', t.tier('Gold'), 'Lin', 'Link', 'lin@example.org', null, 'fall-fair', gen_random_uuid());
select public.complete_join('I-1', now() + interval '1 year');
select t.ok('a join through a signup link names the link', t.joined('lin@example.org') ->> 'source' = 'Fall fair');
select t.ok('and still names the person', t.joined('lin@example.org') -> 'person' ->> 'name' = 'Lin Link');

select public.begin_join('I-2', 'P-GOLD', t.tier('Gold'), 'Ned', 'New', 'ned@example.org');
select public.complete_join('I-2', now() + interval '1 year');
select t.ok('a join with no link has no source', t.joined('ned@example.org') is not null and not (t.joined('ned@example.org') ? 'source'));

select public.begin_join('I-3', 'P-GOLD', t.tier('Gold'), 'Una', 'Unknown', 'una@example.org', null, 'no-such-link');
select public.complete_join('I-3', now() + interval '1 year');
select t.ok('an unknown link has no source', not (t.joined('una@example.org') ? 'source'));

-- They leave, and an admin adds them back later: that join isn't the link's.
update public.subscriptions set status = 'cancelled', cancelled_at = now() where paypal_subscription_id = 'I-1';
delete from public.memberships where person_id = (select id from public.people where email = 'lin@example.org');
insert into public.memberships (person_id) select id from public.people where email = 'lin@example.org';
select t.ok('a later join without a link has no source', (select count(*) = 2 from public.admin_notifications n
  where n.type = 'memberJoins' and n.data -> 'person' ->> 'name' = 'Lin Link')
  and not (t.joined('lin@example.org') ? 'source'));

-- An active subscription from an earlier join doesn't count either.
update public.subscriptions set status = 'active' where paypal_subscription_id = 'I-1';
delete from public.memberships where person_id = (select id from public.people where email = 'lin@example.org');
insert into public.memberships (person_id) select id from public.people where email = 'lin@example.org';
select t.ok('an older active subscription from a link is not this join''s', (select count(*) = 3 from public.admin_notifications n
  where n.type = 'memberJoins' and n.data -> 'person' ->> 'name' = 'Lin Link')
  and not (t.joined('lin@example.org') ? 'source'));

select t.ok('the trigger function is still not callable by anon or authenticated',
  not has_function_privilege('anon', 'public.notify_member_event()', 'execute')
  and not has_function_privilege('authenticated', 'public.notify_member_event()', 'execute'));

select 'ALL JOIN NOTIFICATION SOURCE TESTS PASSED';
