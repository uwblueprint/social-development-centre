\set ON_ERROR_STOP 1
-- One cancellation email: supabase/migrations/20261202001100_cancellation_email_once.sql. Each check raises if it fails.

create schema t;
create function t.ok(p_name text, p_ok boolean) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAIL %', p_name; end if;
  raise notice 'ok  %', p_name;
end;
$$;

create or replace function public.is_admin() returns boolean language sql stable as $$ select true $$;

create function t.member(p_first text, p_unsubscribed boolean default false, p_bounced boolean default false)
returns uuid language plpgsql as $$
declare v_id uuid;
begin
  insert into public.people (email, first_name, unsubscribe_token, unsubscribed_at, unsubscribe_reason, bounced_at)
  values (lower(p_first) || '@example.org', p_first, gen_random_uuid(),
          case when p_unsubscribed then now() end, case when p_unsubscribed then 'self' end, case when p_bounced then now() end)
  returning people.id into v_id;
  insert into public.memberships (person_id, join_emails) values (v_id, false);
  return v_id;
end;
$$;

create function t.cancel(p_first text) returns void language sql as $$
  select public.end_membership((select id from public.people where first_name = p_first), 'member')
$$;

-- Who claim_cancellation_emails hands out now, by first name, with (u) for an unsubscribed person.
create function t.claimed() returns text language sql as $$
  select coalesce(string_agg(first_name || case when unsubscribed then ' (u)' else '' end, ',' order by first_name), '')
  from public.claim_cancellation_emails(50)
$$;

create function t.sent_all() returns void language sql as $$
  select public.mark_cancellation_email_sent(id) from public.membership_cancellations where email_settled_at is null
$$;

create function t.row(p_first text) returns public.membership_cancellations language sql as $$
  select c.* from public.membership_cancellations c join public.people p on p.id = c.person_id
  where p.first_name = p_first order by c.cancelled_at desc limit 1
$$;

create temp table emails (name text primary key, id uuid);
create function t.email(p_name text, p_patch jsonb, p_publish boolean default true) returns uuid language plpgsql as $$
declare v_id uuid := public.create_automatic_email();
begin
  perform public.save_automatic_email(v_id, jsonb_build_object(
    'name', p_name, 'trigger', 'cancelled', 'delay_amount', 0, 'delay_unit', 'days', 'subject', 'Sorry to see you go',
    'body', '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Bye"}]}]}'::jsonb) || p_patch);
  if p_publish and public.publish_automatic_email(v_id) <> '{}'::text[] then raise exception 'did not publish %', p_name; end if;
  insert into emails values (p_name, v_id);
  return v_id;
end;
$$;
create function t.unpublish_all() returns void language sql as $$
  select public.unpublish_automatic_email(id) from public.automatic_emails where state = 'published'
$$;
create function t.e(p_name text) returns uuid language sql as $$ select id from emails where name = p_name $$;

select t.member(n) from unnest(array['Amy', 'Ben', 'Bo', 'Cat', 'Dan', 'Eve', 'Fay', 'Gus', 'Hal', 'Ivy', 'Old', 'Ray']) n;
select t.member('Uma', true);
select t.member('Ula', true);
update public.people set bounced_at = now() where first_name = 'Bo';

-- ---------- no automatic email for cancels: the built-in goes, as before ----------
select t.email('Draft', '{}', false);
select t.cancel('Amy');
select t.ok('only a draft cancel email: the built-in goes', t.claimed() = 'Amy');
select t.sent_all();

-- ---------- a published one that sends on its own replaces it ----------
select t.email('Auto', '{}');
select t.cancel('Ben');
select t.ok('the occurrence is queued with the cancel, before the send straight after it',
  exists (select 1 from public.email_occurrences where context ->> 'cancellation_id' = (t.row('Ben')).id::text and status = 'pending'));
select t.ok('published automatic email: the built-in is not sent', t.claimed() = '');
select t.ok('and is settled as superseded', (select email_settled_at is not null and email_superseded and email_claimed_at is null from t.row('Ben')));
select t.ok('not handed out by a later run either', t.claimed() = '');
select t.cancel('Uma');
select t.ok('unsubscribed, and the automatic email skips them: the built-in still goes', t.claimed() = 'Uma (u)');
select t.cancel('Bo');
select t.ok('bounced: neither', t.claimed() = '' and (select email_settled_at is not null and not email_superseded from t.row('Bo')));
select t.cancel('Old');
select t.claimed();
update public.membership_cancellations set cancelled_at = now() - interval '4 days' where id = (t.row('Old')).id;
-- Superseded, then a member again before either went.
select t.cancel('Ray');
select t.ok('Ray superseded', t.claimed() = '' and (t.row('Ray')).email_superseded);
insert into public.memberships (person_id, join_emails) values ((select id from public.people where first_name = 'Ray'), false);
select t.sent_all();

-- ---------- the automatic email is unpublished after the built-in was settled ----------
select t.unpublish_all();
select t.ok('unpublished within three days: the built-in goes after all; not to someone who rejoined or one older than three days',
  t.claimed() = 'Ben');
select t.ok('Ray is settled, no longer superseded', (select email_settled_at is not null and not email_superseded from t.row('Ray')));
select t.ok('Old stays settled as superseded', (select email_settled_at is not null and email_superseded from t.row('Old')));
select t.sent_all();

-- ---------- trashed after ----------
select t.email('Auto 2', '{}');
select t.cancel('Cat');
select t.ok('Cat superseded', t.claimed() = '');
select public.trash_automatic_email(t.e('Auto 2'));
select t.ok('trashed within three days: the built-in goes after all', t.claimed() = 'Cat');
select t.sent_all();

-- ---------- sent, then trashed: still one email ----------
select t.email('Auto 3', '{}');
select t.cancel('Dan');
select t.ok('Dan superseded', t.claimed() = '');
select public.prepare_due_sends(public.toronto_today());
select public.record_send_result(s.id, 'msg-dan', null) from public.email_sends s
  where s.automatic_email_id = t.e('Auto 3') and s.status = 'sending';
select t.ok('the automatic email went to Dan', exists (select 1 from public.email_sends where automatic_email_id = t.e('Auto 3') and status = 'sent'));
select public.trash_automatic_email(t.e('Auto 3'));
select t.ok('trashed after it went: no built-in', t.claimed() = '' and (t.row('Dan')).email_superseded);

-- ---------- waits for approval: the built-in goes ----------
select t.email('Review', '{"mode": "review"}');
select t.cancel('Eve');
select t.ok('review mode: the built-in goes', t.claimed() = 'Eve');
select t.sent_all();

-- ---------- two published at once ----------
select t.email('Auto 4', '{}');
select t.cancel('Fay');
select t.ok('one waits for approval, one sends on its own: no built-in', t.claimed() = '');
select t.ok('both are queued for Fay', (select count(*) = 2 from public.email_occurrences
  where context ->> 'cancellation_id' = (t.row('Fay')).id::text));
select t.unpublish_all();
select t.ok('unpublished: Fay gets the built-in after all', t.claimed() = 'Fay');
select t.sent_all();

-- ---------- also sends to unsubscribed members ----------
select t.email('Unsubscribed too', '{"send_to_unsubscribed": true}');
select t.cancel('Ula');
select t.ok('unsubscribed, and the automatic email sends to them: no built-in', t.claimed() = '');
select t.unpublish_all();
select t.ok('unpublished: Ula gets the built-in after all, though unsubscribed', t.claimed() = 'Ula (u)');
select t.sent_all();

-- ---------- several days later ----------
select t.email('Later', '{"delay_amount": 5}');
select t.cancel('Gus');
select t.ok('due in five days: no built-in', t.claimed() = ''
  and exists (select 1 from public.email_occurrences where context ->> 'cancellation_id' = (t.row('Gus')).id::text
              and due_on = public.toronto_today() + 5));
update public.people set unsubscribed_at = now(), unsubscribe_reason = 'self' where first_name = 'Gus';
select t.ok('unsubscribed before it went: the built-in goes after all', t.claimed() = 'Gus (u)');
select t.sent_all();
select t.unpublish_all();

-- ---------- conditions leave them out ----------
insert into public.tags (id, name) values ('40000000-0000-0000-0000-000000000001', 'Volunteer');
insert into public.member_tags (person_id, tag_id) select id, '40000000-0000-0000-0000-000000000001' from public.people where first_name = 'Ivy';
select t.email('Volunteers', '{"conditions": {"version": 2, "only": ["40000000-0000-0000-0000-000000000001"], "never": [], "joined": {"op": "any"}}}');
select t.cancel('Hal');
select t.cancel('Ivy');
select t.ok('only volunteers get the automatic email: Hal gets the built-in, Ivy does not', t.claimed() = 'Hal');
select t.sent_all();
select t.unpublish_all();
select t.ok('unpublished: Ivy gets the built-in after all', t.claimed() = 'Ivy');

select t.ok('anon cannot call cancellation_email_covered', not has_function_privilege('anon', 'public.cancellation_email_covered(uuid)', 'execute'));
select t.ok('signed-in cannot call cancellation_email_covered', not has_function_privilege('authenticated', 'public.cancellation_email_covered(uuid)', 'execute'));

select 'ALL CANCELLATION EMAIL ONCE TESTS PASSED';
