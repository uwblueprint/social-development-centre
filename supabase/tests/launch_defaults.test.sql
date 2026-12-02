-- Tests for supabase/seed/launch_defaults.sql, run as the SQL editor runs it (the postgres superuser, nobody
-- signed in): it adds only what's missing, never changes what exists, and every row it adds is one the
-- product's own save, publish and footer checks accept. Each check raises if it fails.

create schema t;
grant usage on schema t to public;
create function t.ok(p_name text, p_ok boolean) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAIL %', p_name; end if;
  raise notice 'ok  %', p_name;
end;
$$;
create function t.snapshot() returns text language sql security definer as $$
  select md5(concat_ws('|',
    (select string_agg(to_jsonb(x)::text, ',' order by x.name) from public.tags x),
    (select string_agg((to_jsonb(x) - 'id')::text, ',' order by x.name, x.state) from public.automatic_emails x),
    (select string_agg(to_jsonb(x)::text, ',') from public.email_footer x),
    (select count(*)::text from public.people), (select count(*)::text from public.member_tags),
    (select count(*)::text from public.email_occurrences), (select count(*)::text from public.email_sends)))
$$;
grant execute on all functions in schema t to public;

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a1', 'admin@example.org');
insert into public.people (id, email, first_name, last_name, user_id) values
  ('10000000-0000-0000-0000-0000000000a1', 'admin@example.org', 'Ada', 'Admin', '00000000-0000-0000-0000-0000000000a1'),
  ('10000000-0000-0000-0000-0000000000b1', 'vee@example.org', 'Vee', 'V', null);
insert into public.admins (person_id) values ('10000000-0000-0000-0000-0000000000a1');

-- ---------- an empty database: everything is added ----------

\ir ../seed/launch_defaults.sql

select t.ok('six tags, with their colours',
  (select count(*) from public.tags) = 6
  and (select string_agg(name || ':' || color, ',' order by name) from public.tags)
    = 'Board:sky,Do not contact:stone,Leadership donor:amber,Paid cash:teal,Ride for Refuge:orange,Volunteer:emerald');
select t.ok('six automatic emails, all drafts, none published',
  (select count(*) from public.automatic_emails) = 6
  and not exists (select 1 from public.automatic_emails where state <> 'draft' or published_at is not null));
select t.ok('every email leaves out Do not contact, with its row showing',
  not exists (select 1 from public.automatic_emails
              where not (conditions -> 'never') ? (select id::text from public.tags where name = 'Do not contact')
                 or conditions -> 'rows' <> '["never"]'));
select t.ok('the leadership thank-you starts from its tag and waits for review',
  exists (select 1 from public.automatic_emails e join public.tags g on g.id = e.trigger_tag_id
          where e.name = 'Thank you, leadership donor' and e.trigger = 'tag_added' and g.name = 'Leadership donor'
            and e.mode = 'review' and e.delay_amount = 0));
select t.ok('the renewal reminder skips Paid cash and Ride for Refuge',
  (select jsonb_array_length(conditions -> 'never') from public.automatic_emails where name = 'Renewal reminder') = 3);
select t.ok('the subject text matches the subject document''s first-name chip',
  (select count(*) from public.automatic_emails
   where subject_doc @> '{"content":[{"content":[{"type":"personalizedText","attrs":{"id":"first_name"}}]}]}'
     and subject like '%[First name]%') = 4);
select t.ok('no email is sent to unsubscribed people', not exists (select 1 from public.automatic_emails where send_to_unsubscribed));
select t.ok('the footer is added', exists (select 1 from public.email_footer where doc::text like '%You are receiving this email%'));

do $$
declare e record;
begin
  for e in select * from public.automatic_emails loop
    perform public.validate_conditions(e.conditions);
  end loop;
end;
$$;
select t.ok('every email''s conditions pass validate_conditions', true);

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select set_config('request.jwt.claims',
  jsonb_build_object('amr', jsonb_build_array(jsonb_build_object('method', 'otp', 'timestamp', extract(epoch from now())::bigint)))::text, false);

begin;
set local role authenticated;
do $$ begin perform public.set_email_footer((select doc from public.email_footer)); end; $$;
select t.ok('the footer saves through set_email_footer as it is', true);
do $$
declare e record;
begin
  for e in select * from public.automatic_emails loop
    perform public.save_automatic_email(e.id, jsonb_build_object(
      'name', e.name, 'description', e.description, 'trigger', e.trigger, 'trigger_tag_id', e.trigger_tag_id,
      'delay_amount', e.delay_amount, 'delay_unit', e.delay_unit, 'conditions', e.conditions, 'mode', e.mode,
      'send_to_unsubscribed', e.send_to_unsubscribed, 'subject', e.subject, 'subject_doc', e.subject_doc, 'body', e.body));
    if cardinality(public.publish_automatic_email(e.id)) > 0 then
      raise exception 'FAIL % has publish blockers: %', e.name, public.publish_automatic_email(e.id);
    end if;
  end loop;
end;
$$;
select t.ok('every email saves and publishes with no blockers', true);
rollback;

reset role;
select t.ok('nothing was published after the rollback',
  not exists (select 1 from public.automatic_emails where state <> 'draft'));

-- ---------- a second run changes nothing ----------

create temp table before_run as select t.snapshot() as s;
\ir ../seed/launch_defaults.sql
select t.ok('a second run adds and changes nothing', (select s from before_run) = t.snapshot());

-- ---------- a database that already has some of it ----------

delete from public.automatic_emails;
delete from public.tags;
delete from public.email_footer;
insert into public.tags (id, name, color) values ('30000000-0000-0000-0000-000000000001', '  volunteer ', 'rose');
insert into public.member_tags (person_id, tag_id) values ('10000000-0000-0000-0000-0000000000b1', '30000000-0000-0000-0000-000000000001');
insert into public.automatic_emails (name, state, trigger, subject, published_at, delay_amount, delay_unit)
values ('Renewal reminder', 'published', 'join_any', 'Our own renewal email', now(), 10, 'months'),
       ('Six-month check-in', 'trash', 'join_any', 'An old one', null, 6, 'months');
insert into public.email_footer (id, doc) values (true, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Our footer"}]}]}');
create temp table before_existing as
  select (select to_jsonb(x) from public.tags x where id = '30000000-0000-0000-0000-000000000001') as tag,
         (select to_jsonb(x) from public.automatic_emails x where name = 'Renewal reminder') as email,
         (select to_jsonb(x) from public.email_footer x) as footer;

\ir ../seed/launch_defaults.sql

select t.ok('an existing tag in other capitals and spacing is reused, unchanged',
  (select count(*) from public.tags where lower(btrim(name)) = 'volunteer') = 1
  and (select tag from before_existing) = (select to_jsonb(x) from public.tags x where id = '30000000-0000-0000-0000-000000000001')
  and (select count(*) from public.tags) = 6);
select t.ok('its members keep it', exists (select 1 from public.member_tags where tag_id = '30000000-0000-0000-0000-000000000001'));
select t.ok('an existing email with the same name is left alone, and not added again',
  (select count(*) from public.automatic_emails where name = 'Renewal reminder') = 1
  and (select email from before_existing) = (select to_jsonb(x) from public.automatic_emails x where name = 'Renewal reminder'));
select t.ok('a trashed email with the same name doesn''t stop the draft',
  (select count(*) from public.automatic_emails where name = 'Six-month check-in' and state = 'draft') = 1
  and (select count(*) from public.automatic_emails where name = 'Six-month check-in' and state = 'trash') = 1);
select t.ok('five drafts were added', (select count(*) from public.automatic_emails where state = 'draft') = 5);
select t.ok('a saved footer is kept', (select footer from before_existing) = (select to_jsonb(x) from public.email_footer x));

select 'ALL LAUNCH DEFAULTS TESTS PASSED';
